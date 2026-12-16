/*
 * Every change to the data goes through these functions. Each one checks the
 * rule again against the latest data, then returns a new copy.
 *
 * Roles
 *  - employee: takes, returns and hands over the keys assigned to them.
 *  - manager (one branch): creates employees and keys, assigns people to keys,
 *    approves handovers outside a key's assigned people.
 *  - admin (Head Office): views everything and creates branch managers.
 */
import type { BankKey, DB, EventType, LogEvent, User } from './types'
import { findUnit, UNITS } from './units'

export type Result = { ok: true; db: DB; message: string } | { ok: false; error: string }

const fail = (error: string): Result => ({ ok: false, error })

/** How long the receiver has to scan and accept a handover. */
export const TRANSFER_MINUTES = 10

export const MIN_PASSWORD = 8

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

/** Names the other key only to the person who has it, so nobody learns where other keys are. */
function oneKeyError(db: DB, userId: string, key: BankKey, you: boolean) {
  const clash = keyConflict(db, userId, key)
  if (!clash) return undefined
  if (!you)
    return clash.holderId === userId
      ? `${userName(db, userId)} already has a key. Only one key at a time.`
      : `${userName(db, userId)} has an offer to answer first.`
  return clash.holderId === userId
    ? `You already have ${clash.name}. Only one key at a time.`
    : `You have an offer for ${clash.name} to answer first.`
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

/** Active employees of the key's branch other than the holder: everyone it could be handed to. */
export function transferCandidates(db: DB, key: BankKey) {
  return db.users.filter(
    (u) => u.role === 'employee' && u.status === 'active' && u.unit === key.unit && u.id !== key.holderId,
  )
}

/** The people this key can be handed to directly. */
export const isPartner = (key: BankKey, userId: string) => key.assignedIds.includes(userId)

/** Handovers waiting for this manager's branch. */
export function pendingRequests(db: DB, manager: User) {
  return db.keys.filter((k) => k.status === 'active' && k.unit === manager.unit && k.requestToId)
}

/* ---------- custody ---------- */

type Guard = { error: string } | { actor: User; key: BankKey }

function custodyGuard(db: DB, actorId: string, code: string, mustBeAssigned = false): Guard {
  const actor = findUser(db, actorId)
  const key = findKey(db, code)
  if (!actor || actor.status !== 'active') return { error: 'Your account is not active.' }
  if (!key) return { error: 'This key is not registered.' }
  if (key.status !== 'active') return { error: 'This key is not active.' }
  if (actor.role !== 'employee' || actor.unit !== key.unit)
    return { error: `Only ${findUnit(key.unit).name} staff can handle this key.` }
  if (mustBeAssigned && !isPartner(key, actor.id)) return { error: `You are not assigned to ${key.name}.` }
  return { actor, key }
}

export function checkOut(db: DB, actorId: string, code: string, now = new Date()): Result {
  const g = custodyGuard(db, actorId, code, true)
  if ('error' in g) return fail(g.error)
  if (g.key.holderId) return fail(`${userName(db, g.key.holderId)} is holding this key.`)
  const busy = oneKeyError(db, actorId, g.key, true)
  if (busy) return fail(busy)
  return commit(
    db,
    `You now have ${g.key.name}.`,
    { type: 'checkout', actorId, keyCode: code, scanned: true },
    { key: { ...g.key, holderId: actorId, heldSince: now.toISOString() } },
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
    { key: { ...g.key, holderId: null, heldSince: null, requestToId: null, requestedAt: null } },
    now,
  )
}

/** A direct handover. It only goes to the people the key is assigned to. */
export function sendTransfer(db: DB, actorId: string, code: string, toId: string, now = new Date()): Result {
  const g = custodyGuard(db, actorId, code)
  if ('error' in g) return fail(g.error)
  if (g.key.holderId !== actorId) return fail('You are not holding this key.')
  if (g.key.transferToId) return fail('A transfer is already pending.')
  if (g.key.requestToId) return fail('Cancel your request to the branch manager first.')
  const to = transferCandidates(db, g.key).find((u) => u.id === toId)
  if (!to) return fail('Choose an active colleague from this branch.')
  if (!isPartner(g.key, toId))
    return fail(`${g.key.name} can only go straight to its assigned people. Ask your branch manager to approve ${to.name}.`)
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

/** A handover to someone the key is not assigned to. The branch manager decides. */
export function requestTransfer(db: DB, actorId: string, code: string, toId: string, now = new Date()): Result {
  const g = custodyGuard(db, actorId, code)
  if ('error' in g) return fail(g.error)
  if (g.key.holderId !== actorId) return fail('You are not holding this key.')
  if (g.key.transferToId) return fail('A transfer is already pending.')
  if (g.key.requestToId) return fail('You already have a request waiting for the branch manager.')
  const to = transferCandidates(db, g.key).find((u) => u.id === toId)
  if (!to) return fail('Choose an active colleague from this branch.')
  if (isPartner(g.key, toId)) return fail(`${to.name} is assigned to this key. Send it directly.`)
  // The one-key rule is checked when the manager approves, so a request can name anyone in the branch.
  return commit(
    db,
    `Request sent to your branch manager to hand ${g.key.name} to ${to.name}.`,
    { type: 'request-sent', actorId, subjectId: toId, keyCode: code },
    { key: { ...g.key, requestToId: toId, requestedAt: now.toISOString() } },
    now,
  )
}

export function cancelRequest(db: DB, actorId: string, code: string, now = new Date()): Result {
  const g = custodyGuard(db, actorId, code)
  if ('error' in g) return fail(g.error)
  if (g.key.holderId !== actorId || !g.key.requestToId) return fail('There is no request to cancel.')
  return commit(
    db,
    'Request cancelled.',
    { type: 'request-cancelled', actorId, subjectId: g.key.requestToId, keyCode: code },
    { key: { ...g.key, requestToId: null, requestedAt: null } },
    now,
  )
}

export function acceptTransfer(db: DB, actorId: string, code: string, now = new Date()): Result {
  // An offer to this person is enough: a manager-approved handover goes to someone not assigned.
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

/* ---------- branch manager ---------- */

function managerOf(db: DB, actorId: string, unit?: string) {
  const actor = findUser(db, actorId)
  if (!actor || actor.status !== 'active' || actor.role !== 'manager') return undefined
  return !unit || actor.unit === unit ? actor : undefined
}

function adminOf(db: DB, actorId: string) {
  const actor = findUser(db, actorId)
  return actor?.role === 'admin' && actor.status === 'active' ? actor : undefined
}

/** Approves or rejects a handover to someone outside the key's assigned people. */
export function reviewRequest(db: DB, actorId: string, code: string, approve: boolean, now = new Date()): Result {
  const key = findKey(db, code)
  if (!key || !managerOf(db, actorId, key.unit)) return fail('Only the branch manager can decide this.')
  if (key.status !== 'active' || !key.requestToId || !key.holderId) return fail('This request has already been handled.')
  const to = findUser(db, key.requestToId)!
  const cleared = { ...key, requestToId: null, requestedAt: null }

  if (!approve)
    return commit(
      db,
      'Request rejected.',
      { type: 'request-rejected', actorId, subjectId: to.id, keyCode: code },
      { key: cleared },
      now,
    )

  if (to.status !== 'active') return fail(`${to.name} is not active. Reject this request.`)
  const busy = oneKeyError(db, to.id, key, false)
  if (busy) return fail(`${busy} Wait, or reject this request.`)
  return commit(
    db,
    `Approved. ${to.name} now has ${TRANSFER_MINUTES} minutes to accept ${key.name}.`,
    { type: 'request-approved', actorId, subjectId: to.id, keyCode: code },
    { key: { ...cleared, transferToId: to.id, transferSentAt: now.toISOString() } },
    now,
  )
}

/** The key this person is assigned to, if any. A person belongs to one key; a key can have many people. */
export function assignedKey(db: DB, userId: string, exceptCode?: string) {
  return db.keys.find((k) => k.status === 'active' && k.code !== exceptCode && k.assignedIds.includes(userId))
}

/** Every person has to be an active employee of the branch, and not already on another key. */
function checkAssignees(db: DB, unit: string, ids: string[], exceptCode?: string) {
  for (const id of ids) {
    const u = findUser(db, id)
    if (!u || u.role !== 'employee' || u.status !== 'active' || u.unit !== unit)
      return 'Assign active employees of this branch only.'
    const other = assignedKey(db, id, exceptCode)
    if (other) return `${u.name} is already assigned to ${other.name}. Remove them from it first.`
  }
  return undefined
}

export function createKey(
  db: DB,
  actorId: string,
  input: { name: string; assignedIds: string[] },
  now = new Date(),
): Result {
  const manager = managerOf(db, actorId)
  if (!manager) return fail('Only a branch manager can create keys.')
  const name = input.name.trim()
  if (!name) return fail('Enter a key name.')
  if (db.keys.some((k) => k.unit === manager.unit && k.status === 'active' && k.name.toLowerCase() === name.toLowerCase()))
    return fail('A key with this name already exists for this branch.')
  const assignedIds = [...new Set(input.assignedIds)]
  const bad = checkAssignees(db, manager.unit, assignedIds)
  if (bad) return fail(bad)

  const key: BankKey = {
    code: nextKeyCode(db, manager.unit),
    name,
    unit: manager.unit,
    status: 'active',
    assignedIds,
    holderId: null,
    heldSince: null,
    transferToId: null,
    transferSentAt: null,
    requestToId: null,
    requestedAt: null,
    createdAt: now.toISOString(),
  }
  return commit(db, `${name} created. Its QR code is ready.`, { type: 'key-registered', actorId, keyCode: key.code }, { key }, now)
}

function nextKeyCode(db: DB, unit: string) {
  const pattern = new RegExp(`^${unit}-K(\\d+)$`)
  const highest = db.keys.reduce((max, k) => Math.max(max, Number(pattern.exec(k.code)?.[1] ?? 0)), 0)
  return `${unit}-K${String(highest + 1).padStart(3, '0')}`
}

/** Replaces the people a key is fixed to. */
export function assignKey(db: DB, actorId: string, code: string, ids: string[], now = new Date()): Result {
  const key = findKey(db, code)
  if (!key || !managerOf(db, actorId, key.unit)) return fail('Only the branch manager can assign this key.')
  if (key.status !== 'active') return fail('This key is not active.')
  const assignedIds = [...new Set(ids)]
  const bad = checkAssignees(db, key.unit, assignedIds, key.code)
  if (bad) return fail(bad)
  return commit(
    db,
    `${key.name} assigned to ${assignedIds.length} ${assignedIds.length === 1 ? 'person' : 'people'}.`,
    { type: 'key-assigned', actorId, keyCode: code },
    { key: { ...key, assignedIds } },
    now,
  )
}

export function retireKey(db: DB, actorId: string, code: string, now = new Date()): Result {
  const key = findKey(db, code)
  if (!key || !managerOf(db, actorId, key.unit)) return fail('Only the branch manager can retire this key.')
  if (key.status !== 'active') return fail('This key is not active.')
  if (key.holderId) return fail('The key must be returned before it can be retired.')
  return commit(
    db,
    `${key.name} retired.`,
    { type: 'key-retired', actorId, keyCode: code },
    { key: { ...key, status: 'retired', assignedIds: [], transferToId: null, transferSentAt: null } },
    now,
  )
}

/* ---------- users ---------- */

interface NewPerson {
  name: string
  staffNo: string
  email: string
  password: string
}

function buildUser(db: DB, input: NewPerson, role: User['role'], unit: string, now: Date): User | string {
  const staffNo = input.staffNo.trim().toUpperCase()
  const email = input.email.trim().toLowerCase()
  const name = input.name.trim()
  if (!name || !staffNo || !email) return 'Fill in every field.'
  if (!/^\S+@\S+\.\S+$/.test(email)) return 'Enter a valid email address.'
  if (input.password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for the password.`
  if (db.users.some((u) => u.staffNo === staffNo)) return 'That staff number is already in use.'
  if (db.users.some((u) => u.email === email)) return 'That email is already in use.'
  return { id: staffNo, staffNo, name, email, unit, password: input.password, role, status: 'active', createdAt: now.toISOString() }
}

/** A branch manager creates an employee account for their own branch. */
export function createEmployee(db: DB, actorId: string, input: NewPerson, now = new Date()): Result {
  const manager = managerOf(db, actorId)
  if (!manager) return fail('Only a branch manager can create employees.')
  const user = buildUser(db, input, 'employee', manager.unit, now)
  if (typeof user === 'string') return fail(user)
  return commit(db, `${user.name} can now sign in.`, { type: 'user-created', actorId, subjectId: user.id }, { user }, now)
}

/** Head Office creates a branch manager. */
export function createManager(db: DB, actorId: string, input: NewPerson & { unit: string }, now = new Date()): Result {
  if (!adminOf(db, actorId)) return fail('Only Head Office can create branch managers.')
  if (!UNITS.some((u) => u.code === input.unit)) return fail('Choose a branch.')
  const user = buildUser(db, input, 'manager', input.unit, now)
  if (typeof user === 'string') return fail(user)
  return commit(db, `${user.name} can now sign in as branch manager.`, { type: 'user-created', actorId, subjectId: user.id }, { user }, now)
}

export type UserAction = 'deactivate' | 'reactivate'

/** Managers handle their own branch's employees. Head Office handles branch managers. */
export function manageUser(db: DB, actorId: string, userId: string, action: UserAction, now = new Date()): Result {
  const actor = findUser(db, actorId)
  const user = findUser(db, userId)
  if (!actor || actor.status !== 'active' || !user) return fail('This account cannot be changed.')
  const allowed =
    (actor.role === 'manager' && user.role === 'employee' && user.unit === actor.unit) ||
    (actor.role === 'admin' && user.role === 'manager')
  if (!allowed) return fail('This account cannot be changed.')

  const from = action === 'deactivate' ? 'active' : 'deactivated'
  if (user.status !== from) return fail('This account has already been updated.')

  if (action === 'deactivate') {
    const tied = db.keys.filter((k) => k.holderId === userId || k.transferToId === userId || k.requestToId === userId)
    if (tied.length)
      return fail(`${user.name} still has keys, offers or requests: ${tied.map((k) => k.name).join(', ')}.`)
  }

  const result = commit(
    db,
    `${user.name} ${action === 'deactivate' ? 'deactivated' : 'reactivated'}.`,
    { type: action === 'deactivate' ? 'user-deactivated' : 'user-reactivated', actorId, subjectId: userId },
    { user: { ...user, status: action === 'deactivate' ? 'deactivated' : 'active' } },
    now,
  )
  if (!result.ok || action === 'reactivate') return result
  // A person who is switched off stops being a partner on any key.
  const keys = result.db.keys.map((k) =>
    k.assignedIds.includes(userId) ? { ...k, assignedIds: k.assignedIds.filter((id) => id !== userId) } : k,
  )
  return { ...result, db: { ...result.db, keys } }
}

export function changePassword(
  db: DB,
  userId: string,
  current: string,
  next: string,
  now = new Date(),
): Result {
  const user = findUser(db, userId)
  if (!user || user.status !== 'active') return fail('Your account is not active.')
  if (user.password !== current) return fail('Your current password is not right.')
  if (next.length < MIN_PASSWORD) return fail(`Use at least ${MIN_PASSWORD} characters for the new password.`)
  if (next === current) return fail('Choose a different password from the current one.')
  return commit(
    db,
    'Password changed.',
    { type: 'password-changed', actorId: userId, subjectId: userId },
    { user: { ...user, password: next } },
    now,
  )
}
