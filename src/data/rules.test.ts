import { describe, expect, it } from 'vitest'
import {
  acceptTransfer,
  addKey,
  checkIn,
  checkOut,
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

describe('custody', () => {
  it('checks a key out and back in', () => {
    let db = ok(checkOut(seed(), 'EMP102', 'BR001-ATM-01', now))
    expect(findKey(db, 'BR001-ATM-01')?.holderId).toBe('EMP102')
    db = ok(checkIn(db, 'EMP102', 'BR001-ATM-01', now))
    expect(findKey(db, 'BR001-ATM-01')?.holderId).toBeNull()
  })

  it('keeps the sender responsible until the receiver accepts', () => {
    let db = ok(sendTransfer(seed(), 'EMP102', 'BR001-ENT-01', 'EMP103', now))
    expect(findKey(db, 'BR001-ENT-01')?.holderId).toBe('EMP102')
    expect(checkIn(db, 'EMP102', 'BR001-ENT-01', now).ok).toBe(false)
    db = ok(acceptTransfer(db, 'EMP103', 'BR001-ENT-01', now))
    expect(findKey(db, 'BR001-ENT-01')).toMatchObject({ holderId: 'EMP103', transferToId: null })
  })

  it('expires a handover nobody accepts, leaving the sender responsible', () => {
    const minutes = (n: number) => new Date(now.getTime() + n * 60_000)
    const sent = ok(sendTransfer(seed(), 'EMP102', 'BR001-ENT-01', 'EMP103', now))

    expect(findKey(expireTransfers(sent, minutes(9)), 'BR001-ENT-01')?.transferToId).toBe('EMP103')
    expect(acceptTransfer(sent, 'EMP103', 'BR001-ENT-01', minutes(10)).ok).toBe(false)

    const lapsed = expireTransfers(sent, minutes(11))
    expect(findKey(lapsed, 'BR001-ENT-01')).toMatchObject({ holderId: 'EMP102', transferToId: null })
    expect(lapsed.events.filter((e) => e.type === 'transfer-expired' && e.keyCode === 'BR001-ENT-01')).toHaveLength(1)
    const late = acceptTransfer(lapsed, 'EMP103', 'BR001-ENT-01', minutes(11))
    expect(late.ok ? '' : late.error).toContain('expired')
    expect(checkIn(lapsed, 'EMP102', 'BR001-ENT-01', minutes(11)).ok).toBe(true)
  })

  it('stops one person holding both vault keys', () => {
    expect(checkOut(seed(), 'EMP101', 'BR001-VLT-B', now).ok).toBe(false)
    const db = ok(checkOut(seed(), 'EMP102', 'BR001-VLT-B', now))
    expect(sendTransfer(db, 'EMP101', 'BR001-VLT-A', 'EMP102', now).ok).toBe(false)
  })

  it('refuses keys from another branch', () => {
    expect(checkOut(seed(), 'EMP201', 'BR001-ATM-01', now).ok).toBe(false)
  })

  it('refuses a key someone else is holding', () => {
    expect(checkOut(seed(), 'EMP102', 'BR001-VLT-A', now).ok).toBe(false)
  })

  it('flags only keys left out past closing, and a transfer does not clear it', () => {
    let db = seed()
    expect(isOverdue(findKey(db, 'BR002-ENT-01')!, now)).toBe(true)
    expect(isOverdue(findKey(db, 'BR002-VLT-A')!, now)).toBe(false)
    db = ok(sendTransfer(db, 'EMP201', 'BR002-ENT-01', 'EMP202', now))
    db = ok(acceptTransfer(db, 'EMP202', 'BR002-ENT-01', now))
    expect(isOverdue(findKey(db, 'BR002-ENT-01')!, now)).toBe(true)
  })

  it('does not seed accidental overdue keys when the demo runs after closing', () => {
    const evening = new Date(2026, 5, 15, 20, 0)
    const db = createSeed(evening)
    expect(db.keys.filter((k) => isOverdue(k, evening)).map((k) => k.code)).toEqual(['BR002-ENT-01'])
  })
})

describe('approvals', () => {
  it('activates a new registration', () => {
    let db = ok(
      register(
        seed(),
        { name: 'Test Person', staffNo: 'emp900', email: 'test@demobank.test', unit: 'BR001', password: 'longenough' },
        now,
      ),
    )
    expect(findUser(db, 'EMP900')?.status).toBe('pending')
    expect(checkOut(db, 'EMP900', 'BR001-ATM-01', now).ok).toBe(false)
    db = ok(manageUser(db, 'ADM001', 'EMP900', 'approve', now))
    expect(checkOut(db, 'EMP900', 'BR001-ATM-01', now).ok).toBe(true)
  })

  it('only lets a requested key work after approval', () => {
    let db = ok(addKey(seed(), 'EMP102', { name: 'Archive Room', unit: 'BR001' }, now))
    const code = db.events[0].keyCode!
    expect(code).toBe('BR001-K002')
    expect(checkOut(db, 'EMP102', code, now).ok).toBe(false)
    db = ok(reviewKey(db, 'ADM001', code, true, false, now))
    expect(checkOut(db, 'EMP102', code, now).ok).toBe(true)
  })

  it('blocks deactivating or retiring while a key is out', () => {
    expect(manageUser(seed(), 'ADM001', 'EMP101', 'deactivate', now).ok).toBe(false)
    expect(retireKey(seed(), 'ADM001', 'BR001-VLT-A', now).ok).toBe(false)
  })

  it('keeps employees out of admin actions', () => {
    expect(manageUser(seed(), 'EMP101', 'EMP104', 'approve', now).ok).toBe(false)
  })
})
