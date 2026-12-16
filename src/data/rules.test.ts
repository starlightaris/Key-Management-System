import { describe, expect, it } from 'vitest'
import {
  acceptTransfer,
  assignedKey,
  assignKey,
  cancelRequest,
  changePassword,
  checkIn,
  checkOut,
  createEmployee,
  createKey,
  createManager,
  declineTransfer,
  expireTransfers,
  findKey,
  findUser,
  manageUser,
  requestTransfer,
  retireKey,
  reviewRequest,
  sendTransfer,
  type Result,
} from './rules'
import { createSeed } from './seed'

/*
 * Sample data (Colombo Fort): Kasun (EMP102) holds Main Vault Key A, assigned to him alone.
 * Amara (EMP103) holds Cash Cabinet, assigned to Amara and Nadia (EMP101), and is offering it
 * to Nadia. Main Vault Key B, ATM Cassette Room and Front Entrance have nobody assigned.
 */
const now = new Date(2026, 5, 15, 11, 0)
const seed = () => createSeed(now)

function ok(result: Result) {
  if (!result.ok) throw new Error(result.error)
  return result.db
}

const error = (result: Result) => (result.ok ? '' : result.error)

/** Nadia answers the offer, so she is free. */
const freeSeed = () => ok(declineTransfer(seed(), 'EMP101', 'CFB-CSH-01', now))

/** Nadia and Amara are both free, and Cash Cabinet is in storage. */
const twoFree = () => ok(checkIn(freeSeed(), 'EMP103', 'CFB-CSH-01', now))

const person = { name: 'Test Person', staffNo: 'emp900', email: 'test@demobank.test', password: 'longenough' }
const another = { name: 'Other Person', staffNo: 'emp901', email: 'other@demobank.test', password: 'longenough' }

/** Two new employees, so there is somebody who is on no key yet. */
const withNewStaff = () => ok(createEmployee(ok(createEmployee(seed(), 'MGR101', person, now)), 'MGR101', another, now))

describe('custody', () => {
  it('checks a key out and back in', () => {
    let db = ok(checkOut(twoFree(), 'EMP101', 'CFB-CSH-01', now))
    expect(findKey(db, 'CFB-CSH-01')?.holderId).toBe('EMP101')
    db = ok(checkIn(db, 'EMP101', 'CFB-CSH-01', now))
    expect(findKey(db, 'CFB-CSH-01')?.holderId).toBeNull()
  })

  it('only lets the assigned people take a key', () => {
    expect(error(checkOut(twoFree(), 'EMP101', 'CFB-VLT-B', now))).toContain('not assigned')
    expect(error(checkOut(twoFree(), 'EMP101', 'CFB-VLT-A', now))).toContain('not assigned')
  })

  it('keeps the sender responsible until the receiver accepts', () => {
    let db = seed()
    expect(findKey(db, 'CFB-CSH-01')?.holderId).toBe('EMP103')
    expect(checkIn(db, 'EMP103', 'CFB-CSH-01', now).ok).toBe(false)
    db = ok(acceptTransfer(db, 'EMP101', 'CFB-CSH-01', now))
    expect(findKey(db, 'CFB-CSH-01')).toMatchObject({ holderId: 'EMP101', transferToId: null })
  })

  it('expires a handover nobody accepts, leaving the sender responsible', () => {
    const minutes = (n: number) => new Date(now.getTime() + n * 60_000)
    const sent = seed()

    expect(findKey(expireTransfers(sent, minutes(9)), 'CFB-CSH-01')?.transferToId).toBe('EMP101')
    expect(acceptTransfer(sent, 'EMP101', 'CFB-CSH-01', minutes(10)).ok).toBe(false)

    const lapsed = expireTransfers(sent, minutes(11))
    expect(findKey(lapsed, 'CFB-CSH-01')).toMatchObject({ holderId: 'EMP103', transferToId: null })
    expect(lapsed.events.filter((e) => e.type === 'transfer-expired' && e.keyCode === 'CFB-CSH-01')).toHaveLength(1)
    expect(error(acceptTransfer(lapsed, 'EMP101', 'CFB-CSH-01', minutes(11)))).toContain('expired')
    expect(checkIn(lapsed, 'EMP103', 'CFB-CSH-01', minutes(11)).ok).toBe(true)
  })

  it('refuses keys from another branch', () => {
    expect(checkOut(twoFree(), 'EMP201', 'CFB-CSH-01', now).ok).toBe(false)
  })

  it('refuses a key someone else is holding', () => {
    expect(error(checkOut(freeSeed(), 'EMP101', 'CFB-CSH-01', now))).toContain('holding')
  })

  it('keeps managers and Head Office away from custody', () => {
    expect(checkOut(twoFree(), 'MGR101', 'CFB-CSH-01', now).ok).toBe(false)
    expect(checkOut(twoFree(), 'ADM001', 'CFB-CSH-01', now).ok).toBe(false)
  })

  it('seeds nobody with more than one key, held or assigned', () => {
    const db = seed()
    for (const u of db.users) {
      expect(db.keys.filter((k) => k.holderId === u.id || k.transferToId === u.id).length).toBeLessThanOrEqual(1)
      expect(db.keys.filter((k) => k.assignedIds.includes(u.id)).length).toBeLessThanOrEqual(1)
    }
  })
})

describe('handovers', () => {
  it('goes straight only to the people the key is assigned to', () => {
    expect(sendTransfer(freeSeed(), 'EMP103', 'CFB-CSH-01', 'EMP101', now).ok).toBe(true)
    expect(error(sendTransfer(twoFree(), 'EMP102', 'CFB-VLT-A', 'EMP103', now))).toContain('assigned people')
    expect(error(requestTransfer(freeSeed(), 'EMP103', 'CFB-CSH-01', 'EMP101', now))).toContain('directly')
  })

  it('needs the branch manager to approve anyone else', () => {
    let db = ok(requestTransfer(twoFree(), 'EMP102', 'CFB-VLT-A', 'EMP103', now))
    expect(findKey(db, 'CFB-VLT-A')).toMatchObject({ requestToId: 'EMP103', transferToId: null })
    expect(sendTransfer(db, 'EMP102', 'CFB-VLT-A', 'EMP101', now).ok).toBe(false)

    // Only the manager of this branch decides.
    expect(reviewRequest(db, 'EMP102', 'CFB-VLT-A', true, now).ok).toBe(false)
    expect(reviewRequest(db, 'MGR201', 'CFB-VLT-A', true, now).ok).toBe(false)
    expect(reviewRequest(db, 'ADM001', 'CFB-VLT-A', true, now).ok).toBe(false)

    db = ok(reviewRequest(db, 'MGR101', 'CFB-VLT-A', true, now))
    expect(findKey(db, 'CFB-VLT-A')).toMatchObject({ holderId: 'EMP102', requestToId: null, transferToId: 'EMP103' })

    // Amara is not assigned, but the approval lets her accept. It is one time only.
    db = ok(acceptTransfer(db, 'EMP103', 'CFB-VLT-A', now))
    expect(findKey(db, 'CFB-VLT-A')?.holderId).toBe('EMP103')
    expect(findKey(db, 'CFB-VLT-A')?.assignedIds).toEqual(['EMP102'])
    db = ok(checkIn(db, 'EMP103', 'CFB-VLT-A', now))
    expect(error(checkOut(db, 'EMP103', 'CFB-VLT-A', now))).toContain('not assigned')
  })

  it('lets the manager reject, and the sender cancel', () => {
    const asked = ok(requestTransfer(twoFree(), 'EMP102', 'CFB-VLT-A', 'EMP103', now))
    const rejected = ok(reviewRequest(asked, 'MGR101', 'CFB-VLT-A', false, now))
    expect(findKey(rejected, 'CFB-VLT-A')).toMatchObject({ requestToId: null, transferToId: null, holderId: 'EMP102' })
    expect(reviewRequest(rejected, 'MGR101', 'CFB-VLT-A', true, now).ok).toBe(false)

    const cancelled = ok(cancelRequest(asked, 'EMP102', 'CFB-VLT-A', now))
    expect(findKey(cancelled, 'CFB-VLT-A')?.requestToId).toBeNull()
  })

  it('lets a request name someone who already has a key, but the manager cannot approve it yet', () => {
    // Amara holds the Cash Cabinet and is not assigned to Main Vault Key A.
    const db = ok(requestTransfer(freeSeed(), 'EMP102', 'CFB-VLT-A', 'EMP103', now))
    expect(findKey(db, 'CFB-VLT-A')?.requestToId).toBe('EMP103')
    const blocked = error(reviewRequest(db, 'MGR101', 'CFB-VLT-A', true, now))
    expect(blocked).toContain('already has a key')
    expect(blocked).not.toContain('Cash Cabinet')
    expect(reviewRequest(db, 'MGR101', 'CFB-VLT-A', false, now).ok).toBe(true)
  })

  it('will not approve a handover to someone with an unanswered offer', () => {
    const db = ok(requestTransfer(seed(), 'EMP102', 'CFB-VLT-A', 'EMP101', now))
    expect(error(reviewRequest(db, 'MGR101', 'CFB-VLT-A', true, now))).toContain('offer')
  })

  it('will not approve a handover to someone who has since taken a key', () => {
    let db = ok(requestTransfer(twoFree(), 'EMP102', 'CFB-VLT-A', 'EMP103', now))
    db = ok(checkOut(db, 'EMP103', 'CFB-CSH-01', now))
    expect(error(reviewRequest(db, 'MGR101', 'CFB-VLT-A', true, now))).toContain('already has')
  })

  it('drops a waiting request when the key is returned', () => {
    let db = ok(requestTransfer(twoFree(), 'EMP102', 'CFB-VLT-A', 'EMP103', now))
    db = ok(checkIn(db, 'EMP102', 'CFB-VLT-A', now))
    expect(findKey(db, 'CFB-VLT-A')?.requestToId).toBeNull()
  })
})

describe('keys', () => {
  it('lets a branch manager create a key and assign several people to it', () => {
    let db = ok(createKey(withNewStaff(), 'MGR101', { name: 'Archive Room', assignedIds: ['EMP900', 'EMP901'] }, now))
    const code = db.events[0].keyCode!
    expect(code).toBe('CFB-K001')
    expect(findKey(db, code)).toMatchObject({ unit: 'CFB', status: 'active', assignedIds: ['EMP900', 'EMP901'] })
    db = ok(checkOut(db, 'EMP900', code, now))
    expect(findKey(db, code)?.holderId).toBe('EMP900')
    expect(checkOut(db, 'EMP101', code, now).ok).toBe(false)
  })

  it('only lets managers create keys, with free people from their own branch', () => {
    const input = { name: 'Archive Room', assignedIds: [] as string[] }
    expect(createKey(withNewStaff(), 'ADM001', { ...input, assignedIds: ['EMP900'] }, now).ok).toBe(false)
    expect(createKey(withNewStaff(), 'EMP101', { ...input, assignedIds: ['EMP900'] }, now).ok).toBe(false)
    expect(createKey(withNewStaff(), 'MGR101', { ...input, assignedIds: ['EMP201'] }, now).ok).toBe(false)
    expect(createKey(withNewStaff(), 'MGR101', { ...input, assignedIds: ['MGR101'] }, now).ok).toBe(false)
    expect(createKey(withNewStaff(), 'MGR101', { ...input, name: 'cash cabinet' }, now).ok).toBe(false)
  })

  it('puts each person on one key only', () => {
    // Nadia is already on Cash Cabinet.
    const taken = createKey(seed(), 'MGR101', { name: 'Archive Room', assignedIds: ['EMP101'] }, now)
    expect(error(taken)).toContain('already assigned to Cash Cabinet')
    expect(error(assignKey(seed(), 'MGR101', 'CFB-ENT-01', ['EMP101'], now))).toContain('already assigned')
    expect(assignedKey(seed(), 'EMP101')?.code).toBe('CFB-CSH-01')

    // Moving her is explicit: take her off Cash Cabinet first.
    let db = ok(assignKey(seed(), 'MGR101', 'CFB-CSH-01', ['EMP103'], now))
    db = ok(assignKey(db, 'MGR101', 'CFB-ENT-01', ['EMP101'], now))
    expect(findKey(db, 'CFB-ENT-01')?.assignedIds).toEqual(['EMP101'])
  })

  it('keeps a key’s own people when its list is saved again', () => {
    expect(assignKey(seed(), 'MGR101', 'CFB-CSH-01', ['EMP103', 'EMP101'], now).ok).toBe(true)
  })

  it('changes who a key is assigned to, and only a manager of that branch can', () => {
    const db = ok(assignKey(withNewStaff(), 'MGR101', 'CFB-ENT-01', ['EMP900', 'EMP901'], now))
    expect(checkOut(db, 'EMP900', 'CFB-ENT-01', now).ok).toBe(true)
    expect(checkOut(db, 'EMP103', 'CFB-ENT-01', now).ok).toBe(false)
    expect(assignKey(withNewStaff(), 'MGR201', 'CFB-ENT-01', ['EMP900'], now).ok).toBe(false)
    expect(assignKey(withNewStaff(), 'EMP101', 'CFB-ENT-01', ['EMP900'], now).ok).toBe(false)
  })

  it('blocks retiring a key while it is out, and frees its people when retired', () => {
    expect(retireKey(seed(), 'MGR101', 'CFB-VLT-A', now).ok).toBe(false)
    expect(retireKey(seed(), 'MGR201', 'CFB-VLT-B', now).ok).toBe(false)
    const db = ok(retireKey(twoFree(), 'MGR101', 'CFB-CSH-01', now))
    expect(findKey(db, 'CFB-CSH-01')?.assignedIds).toEqual([])
    expect(assignKey(db, 'MGR101', 'CFB-ENT-01', ['EMP101'], now).ok).toBe(true)
  })
})

describe('accounts', () => {
  it('lets a branch manager create an employee for their own branch', () => {
    const db = ok(createEmployee(seed(), 'MGR101', person, now))
    expect(findUser(db, 'EMP900')).toMatchObject({ role: 'employee', unit: 'CFB', status: 'active' })
    expect(createEmployee(db, 'MGR101', person, now).ok).toBe(false)
    expect(createEmployee(seed(), 'EMP101', person, now).ok).toBe(false)
    expect(createEmployee(seed(), 'ADM001', person, now).ok).toBe(false)
    expect(createEmployee(seed(), 'MGR101', { ...person, password: 'short' }, now).ok).toBe(false)
  })

  it('lets Head Office create branch managers, and nobody else', () => {
    const input = { ...person, staffNo: 'mgr900', unit: 'KDY' }
    const db = ok(createManager(seed(), 'ADM001', input, now))
    expect(findUser(db, 'MGR900')).toMatchObject({ role: 'manager', unit: 'KDY' })
    expect(createManager(seed(), 'MGR101', input, now).ok).toBe(false)
    expect(createManager(seed(), 'ADM001', { ...input, unit: 'XXX' }, now).ok).toBe(false)
  })

  it('lets a manager deactivate their own employees, taking them off their key', () => {
    const db = ok(manageUser(freeSeed(), 'MGR101', 'EMP101', 'deactivate', now))
    expect(findUser(db, 'EMP101')?.status).toBe('deactivated')
    expect(findKey(db, 'CFB-CSH-01')?.assignedIds).toEqual(['EMP103'])
    expect(checkOut(db, 'EMP101', 'CFB-CSH-01', now).ok).toBe(false)
    expect(findUser(ok(manageUser(db, 'MGR101', 'EMP101', 'reactivate', now)), 'EMP101')?.status).toBe('active')
  })

  it('blocks deactivating someone who holds a key or has an offer', () => {
    expect(manageUser(seed(), 'MGR101', 'EMP102', 'deactivate', now).ok).toBe(false)
    expect(manageUser(seed(), 'MGR101', 'EMP101', 'deactivate', now).ok).toBe(false)
  })

  it('keeps each role to its own people', () => {
    expect(manageUser(seed(), 'MGR201', 'EMP102', 'deactivate', now).ok).toBe(false)
    expect(manageUser(seed(), 'EMP101', 'EMP102', 'deactivate', now).ok).toBe(false)
    expect(manageUser(seed(), 'ADM001', 'EMP102', 'deactivate', now).ok).toBe(false)
    expect(manageUser(seed(), 'MGR101', 'MGR201', 'deactivate', now).ok).toBe(false)
    expect(findUser(ok(manageUser(seed(), 'ADM001', 'MGR101', 'deactivate', now)), 'MGR101')?.status).toBe('deactivated')
  })

  it('lets a person change their own password', () => {
    expect(changePassword(seed(), 'EMP101', 'wrong-one', 'NewPassword1', now).ok).toBe(false)
    expect(changePassword(seed(), 'EMP101', 'Staff@123', 'short', now).ok).toBe(false)
    expect(changePassword(seed(), 'EMP101', 'Staff@123', 'Staff@123', now).ok).toBe(false)
    const db = ok(changePassword(seed(), 'EMP101', 'Staff@123', 'NewPassword1', now))
    expect(findUser(db, 'EMP101')?.password).toBe('NewPassword1')
    expect(db.events[0]).toMatchObject({ type: 'password-changed', actorId: 'EMP101' })
  })
})
