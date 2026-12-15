/*
 * Every change to the data goes through these functions. Each one checks the
 * rule again against the latest data, then returns a new copy.
 */
import type { BankKey, DB, EventType, LogEvent, User } from './types'
import { findUnit } from './units'

export type Result = { ok: true; db: DB; message: string } | { ok: false; error: string }

const fail = (error: string): Result => ({ ok: false, error })

/** How long the receiver has to scan and accept a handover. */
export const TRANSFER_MINUTES = 10

function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function commit(
  db: DB,
  message: string,
  event: { type: EventType; actorId: string; keyCode?: string; subjectId?: string; scanned?: boolean },
  patch: { key?: BankKey; user?: User },
  now: Date,
): Result {
  const replace = <T,>(list: T[], item: T, same: (a: T) => boolean) =>
    list.some(same) ? list.map((x) => (same(x) ? item : x)) : [...list, item]

  const entry: LogEvent = { ...event, id: newId(), at: now.toISOString() }
  return {
    ok: true,
    message,
    db: {
      users: patch.user ? replace(db.users, patch.user, (u) => u.id === patch.user!.id) : db.users,
      keys: patch.key ? replace(db.keys, patch.key, (k) => k.code === patch.key!.code) : db.keys,
      events: [entry, ...db.events],
    },
  }
}

/* ---------- queries ---------- */

export const findUser = (db: DB, id: string | null | undefined) => db.users.find((u) => u.id === id)
export const findKey = (db: DB, code: string) => db.keys.find((k) => k.code === code)
export const userName = (db: DB, id: string | null | undefined) => findUser(db, id)?.name ?? 'Unknown'

/**
 * One person holds one key at a time. This is the key (held, or offered and not
 * yet answered) that stops them taking `key`, if there is one.
 */
export function keyConflict(db: DB, userId: string, key: BankKey) {
  return db.keys.find(
    (k) =>
      k.code !== key.code && k.status === 'active' && (k.holderId === userId || k.transferToId === userId),
  )
}

function oneKeyError(db: DB, userId: string, key: BankKey, you: boolean) {
  const clash = keyConflict(db, userId, key)
  if (!clash) return undefined
  const who = you ? 'You' : userName(db, userId)
  const verb = you ? 'have' : 'has'
  return clash.holderId === userId
    ? `${who} already ${verb} ${clash.name}. Only one key at a time.`
    : `${who} ${verb} an offer for ${clash.name} to answer first.`
}

export function isOverdue(key: BankKey, now: Date = new Date()) {
  if (!key.holderId || !key.outSince) return false
  const out = new Date(key.outSince)
  const [h, m] = findUnit(key.unit).closes.split(':').map(Number)
  const due = new Date(out)
  due.setHours(h, m, 0, 0)
  if (due <= out) due.setDate(due.getDate() + 1)
  return now > due
}

export function transferDeadline(key: BankKey) {
  if (!key.transferToId || !key.transferSentAt) return null
  return new Date(new Date(key.transferSentAt).getTime() + TRANSFER_MINUTES * 60_000)
}

const hasExpired = (key: BankKey, now: Date) => {
  const deadline = transferDeadline(key)
  return !!deadline && deadline <= now
}

/**
 * Drops handovers nobody accepted in time. The sender stays responsible.
 * Returns the same object when there is nothing to expire.
 */
export function expireTransfers(db: DB, now: Date = new Date()): DB {
  const due = db.keys.filter((k) => hasExpired(k, now))
  if (!due.length) return db

  const entries: LogEvent[] = due.map((k) => ({
    // Derived from the offer, so two open tabs record the same entry.
    id: `expired-${k.code}-${k.transferSentAt}`,
    at: transferDeadline(k)!.toISOString(),
    type: 'transfer-expired',
    actorId: k.holderId!,
    subjectId: k.transferToId!,
    keyCode: k.code,
  }))
  return {
    users: db.users,
    keys: db.keys.map((k) => (due.includes(k) ? { ...k, transferToId: null, transferSentAt: null } : k)),
    events: [...entries, ...db.events].sort((a, b) => b.at.localeCompare(a.at)),
  }
}

/** Employees who could receive this key from its current holder. */
export function transferCandidates(db: DB, key: BankKey) {
  return db.users.filter(
    (u) => u.role === 'employee' && u.status === 'active' && u.unit === key.unit && u.id !== key.holderId,
  )
}

/* ---------- custody ---------- */

type Guard = { error: string } | { actor: User; key: BankKey }

function custodyGuard(db: DB, actorId: string, code: string): Guard {
  const actor = findUser(db, actorId)
  const key = findKey(db, code)
  if (!actor || actor.status !== 'active') return { error: 'Your account is not active.' }
  if (!key) return { error: 'This key is not registered.' }
  if (key.status !== 'active') return { error: 'This key is not active.' }
  if (actor.role !== 'employee' || actor.unit !== key.unit)
    return { error: `Only ${findUnit(key.unit).name} staff can handle this key.` }
  return { actor, key }
}

export function checkOut(db: DB, actorId: string, code: string, now = new Date()): Result {
  const g = custodyGuard(db, actorId, code)
  if ('error' in g) return fail(g.error)
  if (g.key.holderId) return fail(`${userName(db, g.key.holderId)} is holding this key.`)
  const busy = oneKeyError(db, actorId, g.key, true)
  if (busy) return fail(busy)
  const at = now.toISOString()
  return commit(
    db,
    `You now have ${g.key.name}.`,
    { type: 'checkout', actorId, keyCode: code, scanned: true },
    { key: { ...g.key, holderId: actorId, heldSince: at, outSince: at } },
    now,
  )
}

export function checkIn(db: DB, actorId: string, code: string, now = new Date()): Result {
  const g = custodyGuard(db, actorId, code)
  if ('error' in g) return fail(g.error)
  if (g.key.holderId !== actorId) return fail('You are not holding this key.')
  if (g.key.transferToId) return fail('Cancel the pending transfer first.')
  return commit(
    db,
    `${g.key.name} returned to storage.`,
    { type: 'checkin', actorId, keyCode: code, scanned: true },
    { key: { ...g.key, holderId: null, heldSince: null, outSince: null } },
    now,
  )
}

export function sendTransfer(db: DB, actorId: string, code: string, toId: string, now = new Date()): Result {
  const g = custodyGuard(db, actorId, code)
  if ('error' in g) return fail(g.error)
  if (g.key.holderId !== actorId) return fail('You are not holding this key.')
  if (g.key.transferToId) return fail('A transfer is already pending.')
  const to = transferCandidates(db, g.key).find((u) => u.id === toId)
  if (!to) return fail('Choose an active colleague from this branch.')
  const busy = oneKeyError(db, toId, g.key, false)
  if (busy) return fail(busy)
  return commit(
    db,
    `Sent to ${to.name}. They have ${TRANSFER_MINUTES} minutes to accept.`,
    { type: 'transfer-sent', actorId, subjectId: toId, keyCode: code },
    { key: { ...g.key, transferToId: toId, transferSentAt: now.toISOString() } },
    now,
  )
}

export function acceptTransfer(db: DB, actorId: string, code: string, now = new Date()): Result {
  const g = custodyGuard(db, actorId, code)
  if ('error' in g) return fail(g.error)
  const lapsed = db.events.find((e) => e.keyCode === code)
  if (
    (g.key.transferToId === actorId && hasExpired(g.key, now)) ||
    (!g.key.transferToId && lapsed?.type === 'transfer-expired' && lapsed.subjectId === actorId)
  )
    return fail(`This handover has expired. Ask ${userName(db, g.key.holderId)} to send it again.`)
  if (g.key.transferToId !== actorId) return fail('This key is not being transferred to you.')
  const busy = oneKeyError(db, actorId, g.key, true)
  if (busy) return fail(busy)
  return commit(
    db,
    `You now have ${g.key.name}.`,
    { type: 'transfer-accepted', actorId, subjectId: g.key.holderId!, keyCode: code, scanned: true },
    { key: { ...g.key, holderId: actorId, heldSince: now.toISOString(), transferToId: null, transferSentAt: null } },
    now,
  )
}

export function declineTransfer(db: DB, actorId: string, code: string, now = new Date()): Result {
  const g = custodyGuard(db, actorId, code)
  if ('error' in g) return fail(g.error)
  if (g.key.transferToId !== actorId) return fail('This key is not being transferred to you.')
  return commit(
    db,
    'Transfer declined.',
    { type: 'transfer-declined', actorId, subjectId: g.key.holderId!, keyCode: code },
    { key: { ...g.key, transferToId: null, transferSentAt: null } },
    now,
  )
}

export function cancelTransfer(db: DB, actorId: string, code: string, now = new Date()): Result {
  const g = custodyGuard(db, actorId, code)
  if ('error' in g) return fail(g.error)
  if (g.key.holderId !== actorId || !g.key.transferToId) return fail('There is no transfer to cancel.')
  return commit(
    db,
    'Transfer cancelled.',
    { type: 'transfer-cancelled', actorId, subjectId: g.key.transferToId, keyCode: code },
    { key: { ...g.key, transferToId: null, transferSentAt: null } },
    now,
  )
}

/* ---------- keys ---------- */

function nextKeyCode(db: DB, unit: string) {
  const pattern = new RegExp(`^${unit}-K(\\d+)$`)
  const highest = db.keys.reduce((max, k) => Math.max(max, Number(pattern.exec(k.code)?.[1] ?? 0)), 0)
  return `${unit}-K${String(highest + 1).padStart(3, '0')}`
}

/** Employees raise a request. Keys added by an admin are active straight away. */
export function addKey(
  db: DB,
  actorId: string,
  input: { name: string; unit: string },
  now = new Date(),
): Result {
  const actor = findUser(db, actorId)
  if (!actor || actor.status !== 'active') return fail('Your account is not active.')
  const name = input.name.trim()
  if (!name) return fail('Enter a key name.')
  const duplicate = db.keys.some(
    (k) =>
      k.unit === input.unit &&
      k.name.toLowerCase() === name.toLowerCase() &&
      (k.status === 'active' || k.status === 'pending'),
  )
  if (duplicate) return fail('A key with this name already exists for that branch.')

  const isAdmin = actor.role === 'admin'
  const key: BankKey = {
    code: nextKeyCode(db, input.unit),
    name,
    unit: input.unit,
    status: isAdmin ? 'active' : 'pending',
    holderId: null,
    heldSince: null,
    outSince: null,
    transferToId: null,
    transferSentAt: null,
    requestedById: isAdmin ? null : actorId,
    createdAt: now.toISOString(),
  }
  return commit(
    db,
    isAdmin ? `${name} registered. Its QR code is ready.` : 'Request sent to Head Office.',
    { type: isAdmin ? 'key-registered' : 'key-requested', actorId, keyCode: key.code },
    { key },
    now,
  )
}

function adminGuard(db: DB, actorId: string) {
  const actor = findUser(db, actorId)
  return actor?.role === 'admin' && actor.status === 'active'
}

export function reviewKey(
  db: DB,
  actorId: string,
  code: string,
  approve: boolean,
  now = new Date(),
): Result {
  if (!adminGuard(db, actorId)) return fail('Admin access required.')
  const key = findKey(db, code)
  if (!key || key.status !== 'pending') return fail('This request has already been handled.')
  return commit(
    db,
    approve ? `${key.name} approved. Its QR code is now active.` : `${key.name} rejected.`,
    { type: approve ? 'key-approved' : 'key-rejected', actorId, keyCode: code },
    { key: { ...key, status: approve ? 'active' : 'rejected' } },
    now,
  )
}

export function retireKey(db: DB, actorId: string, code: string, now = new Date()): Result {
  if (!adminGuard(db, actorId)) return fail('Admin access required.')
  const key = findKey(db, code)
  if (!key || key.status !== 'active') return fail('This key is not active.')
  if (key.holderId) return fail('The key must be returned before it can be retired.')
  return commit(
    db,
    `${key.name} retired.`,
    { type: 'key-retired', actorId, keyCode: code },
    { key: { ...key, status: 'retired' } },
    now,
  )
}

/* ---------- users ---------- */

export function register(
  db: DB,
  input: { name: string; staffNo: string; email: string; unit: string; password: string },
  now = new Date(),
): Result {
  const staffNo = input.staffNo.trim().toUpperCase()
  const email = input.email.trim().toLowerCase()
  const name = input.name.trim()
  if (!name || !staffNo || !email || !input.unit) return fail('Fill in every field.')
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail('Enter a valid email address.')
  if (input.password.length < 8) return fail('Use at least 8 characters for the password.')

  const existing = db.users.find((u) => u.staffNo === staffNo)
  if (existing && existing.status !== 'rejected') return fail('That staff number is already registered.')
  if (db.users.some((u) => u.email === email && u.staffNo !== staffNo && u.status !== 'rejected'))
    return fail('That email is already registered.')

  const user: User = {
    id: staffNo,
    staffNo,
    name,
    email,
    unit: input.unit,
    password: input.password,
    role: 'employee',
    status: 'pending',
    createdAt: now.toISOString(),
  }
  return commit(
    db,
    'Registration sent for approval.',
    { type: 'user-registered', actorId: user.id, subjectId: user.id },
    { user },
    now,
  )
}

export type UserAction = 'approve' | 'reject' | 'deactivate' | 'reactivate'

export function manageUser(db: DB, actorId: string, userId: string, action: UserAction, now = new Date()): Result {
  if (!adminGuard(db, actorId)) return fail('Admin access required.')
  const user = findUser(db, userId)
  if (!user || user.role === 'admin') return fail('This account cannot be changed.')

  const steps = {
    approve: { from: 'pending', to: 'active', type: 'user-approved', done: 'approved' },
    reject: { from: 'pending', to: 'rejected', type: 'user-rejected', done: 'rejected' },
    deactivate: { from: 'active', to: 'deactivated', type: 'user-deactivated', done: 'deactivated' },
    reactivate: { from: 'deactivated', to: 'active', type: 'user-reactivated', done: 'reactivated' },
  } as const
  const step = steps[action]
  if (user.status !== step.from) return fail('This account has already been updated.')

  if (action === 'deactivate') {
    const tied = db.keys.filter((k) => k.holderId === userId || k.transferToId === userId)
    if (tied.length)
      return fail(`${user.name} still has keys or pending transfers: ${tied.map((k) => k.name).join(', ')}.`)
  }

  return commit(
    db,
    `${user.name} ${step.done}.`,
    { type: step.type, actorId, subjectId: userId },
    { user: { ...user, status: step.to } },
    now,
  )
}
