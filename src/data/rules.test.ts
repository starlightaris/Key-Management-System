import { describe, expect, it } from 'vitest'
import {
  acceptTransfer,
  addKey,
  checkIn,
  checkOut,
  declineTransfer,
  expireTransfers,
  findKey,
  findUser,
  isOverdue,
  manageUser,
  register,
  retireKey,
  reviewKey,
  sendTransfer,
  type Result,
} from './rules'
import { createSeed } from './seed'

const now = new Date(2026, 5, 15, 11, 0)
const seed = () => createSeed(now)

function ok(result: Result) {
  if (!result.ok) throw new Error(result.error)
  return result.db
}

/** Nadia (EMP101) starts with an offer pending, so she answers it to be free. */
const freeSeed = () => ok(declineTransfer(seed(), 'EMP101', 'CFB-CSH-01', now))

describe('custody', () => {
  it('checks a key out and back in', () => {
    let db = ok(checkOut(freeSeed(), 'EMP101', 'CFB-ATM-01', now))
    expect(findKey(db, 'CFB-ATM-01')?.holderId).toBe('EMP101')
    db = ok(checkIn(db, 'EMP101', 'CFB-ATM-01', now))
    expect(findKey(db, 'CFB-ATM-01')?.holderId).toBeNull()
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
    const late = acceptTransfer(lapsed, 'EMP101', 'CFB-CSH-01', minutes(11))
    expect(late.ok ? '' : late.error).toContain('expired')
    expect(checkIn(lapsed, 'EMP103', 'CFB-CSH-01', minutes(11)).ok).toBe(true)
  })

  it('lets a person hold only one key at a time', () => {
    // Already holding a key.
    const held = checkOut(seed(), 'EMP102', 'CFB-ATM-01', now)
    expect(held.ok ? '' : held.error).toContain('already have')
    // An unanswered offer counts too.
    const offered = checkOut(seed(), 'EMP101', 'CFB-ATM-01', now)
    expect(offered.ok ? '' : offered.error).toContain('offer')
    // Once free, one key is fine and a second is not.
    const db = ok(checkOut(freeSeed(), 'EMP101', 'CFB-ATM-01', now))
    expect(checkOut(db, 'EMP101', 'CFB-VLT-B', now).ok).toBe(false)
    // A key cannot be handed to someone who already has one.
    expect(sendTransfer(db, 'EMP103', 'CFB-CSH-01', 'EMP101', now).ok).toBe(false)
    expect(sendTransfer(db, 'EMP103', 'CFB-CSH-01', 'EMP102', now).ok).toBe(false)
  })

  it('applies to every key, not only vault keys', () => {
    const db = ok(checkOut(freeSeed(), 'EMP101', 'CFB-ENT-01', now))
    expect(checkOut(db, 'EMP101', 'CFB-ATM-01', now).ok).toBe(false)
    const back = ok(checkIn(db, 'EMP101', 'CFB-ENT-01', now))
    expect(checkOut(back, 'EMP101', 'CFB-ATM-01', now).ok).toBe(true)
  })

  it('refuses keys from another branch', () => {
    expect(checkOut(seed(), 'EMP201', 'CFB-ATM-01', now).ok).toBe(false)
  })

  it('refuses a key someone else is holding', () => {
    const result = checkOut(freeSeed(), 'EMP101', 'CFB-VLT-A', now)
    expect(result.ok ? '' : result.error).toContain('holding')
  })

  it('flags only keys left out past closing, and a transfer does not clear it', () => {
    let db = seed()
    expect(isOverdue(findKey(db, 'KDY-ENT-01')!, now)).toBe(true)
    expect(isOverdue(findKey(db, 'KDY-VLT-A')!, now)).toBe(false)
    db = ok(checkIn(db, 'EMP202', 'KDY-VLT-A', now))
    db = ok(sendTransfer(db, 'EMP201', 'KDY-ENT-01', 'EMP202', now))
    db = ok(acceptTransfer(db, 'EMP202', 'KDY-ENT-01', now))
    expect(isOverdue(findKey(db, 'KDY-ENT-01')!, now)).toBe(true)
  })

  it('does not seed accidental overdue keys when the demo runs after closing', () => {
    const evening = new Date(2026, 5, 15, 20, 0)
    const db = createSeed(evening)
    expect(db.keys.filter((k) => isOverdue(k, evening)).map((k) => k.code)).toEqual(['KDY-ENT-01'])
  })

  it('seeds nobody with more than one key', () => {
    const db = seed()
    const tied = db.users.map((u) => db.keys.filter((k) => k.holderId === u.id || k.transferToId === u.id).length)
    expect(Math.max(...tied)).toBe(1)
  })
})

describe('approvals', () => {
  it('activates a new registration', () => {
    let db = ok(
      register(
        seed(),
        { name: 'Test Person', staffNo: 'emp900', email: 'test@demobank.test', unit: 'CFB', password: 'longenough' },
        now,
      ),
    )
    expect(findUser(db, 'EMP900')?.status).toBe('pending')
    expect(checkOut(db, 'EMP900', 'CFB-ATM-01', now).ok).toBe(false)
    db = ok(manageUser(db, 'ADM001', 'EMP900', 'approve', now))
    expect(checkOut(db, 'EMP900', 'CFB-ATM-01', now).ok).toBe(true)
  })

  it('only lets a requested key work after approval', () => {
    let db = ok(addKey(freeSeed(), 'EMP101', { name: 'Archive Room', unit: 'CFB' }, now))
    const code = db.events[0].keyCode!
    expect(code).toBe('CFB-K002')
    expect(checkOut(db, 'EMP101', code, now).ok).toBe(false)
    db = ok(reviewKey(db, 'ADM001', code, true, now))
    expect(checkOut(db, 'EMP101', code, now).ok).toBe(true)
  })

  it('blocks deactivating or retiring while a key is out', () => {
    expect(manageUser(seed(), 'ADM001', 'EMP102', 'deactivate', now).ok).toBe(false)
    expect(retireKey(seed(), 'ADM001', 'CFB-VLT-A', now).ok).toBe(false)
  })

  it('keeps employees out of admin actions', () => {
    expect(manageUser(seed(), 'EMP101', 'EMP104', 'approve', now).ok).toBe(false)
  })
})
