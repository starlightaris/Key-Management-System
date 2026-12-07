import seedKeys from './seed-keys.json'
import type { BankKey, DB, LogEvent, Role, User, UserStatus } from './types'
import { findUnit } from './units'

/*
 * DEMO DATA ONLY. These accounts and passwords exist to try the app out and
 * are kept in the browser. Never reuse them anywhere real.
 */
export const DEMO_ADMIN_PASSWORD = 'Admin@123'
export const DEMO_STAFF_PASSWORD = 'Staff@123'

/** Accounts offered on the sign-in screen. */
export const DEMO_ACCOUNTS = [
  { staffNo: 'ADM001', password: DEMO_ADMIN_PASSWORD, label: 'Admin, Head Office' },
  { staffNo: 'EMP101', password: DEMO_STAFF_PASSWORD, label: 'Nadia, Main Street' },
  { staffNo: 'EMP102', password: DEMO_STAFF_PASSWORD, label: 'Kasun, Main Street' },
  { staffNo: 'EMP201', password: DEMO_STAFF_PASSWORD, label: 'Dinesh, Lakeside' },
]

function user(
  staffNo: string,
  name: string,
  unit: string,
  status: UserStatus,
  createdAt: string,
  role: Role = 'employee',
): User {
  const [first] = name.toLowerCase().split(' ')
  return {
    id: staffNo,
    staffNo,
    name,
    unit,
    status,
    role,
    createdAt,
    email: `${first}@demobank.test`,
    password: role === 'admin' ? DEMO_ADMIN_PASSWORD : DEMO_STAFF_PASSWORD,
  }
}

const MINUTE = 60_000

export function createSeed(now: Date = new Date()): DB {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * MINUTE)
  const DAY = 24 * 60
  const joined = ago(60 * DAY).toISOString()

  /** A recent time that stays on this side of the last closing time, so it is not overdue. */
  const recent = (unitCode: string, minutes: number) => {
    const [h, m] = findUnit(unitCode).closes.split(':').map(Number)
    const lastClose = new Date(now)
    lastClose.setHours(h, m, 0, 0)
    if (lastClose > now) lastClose.setDate(lastClose.getDate() - 1)
    const earliest = Math.min(lastClose.getTime() + MINUTE, now.getTime())
    return new Date(Math.max(ago(minutes).getTime(), earliest)).toISOString()
  }

  const users: User[] = [
    user('ADM001', 'Ruwan Jayasuriya', 'HO000', 'active', joined, 'admin'),
    user('EMP101', 'Nadia Perera', 'BR001', 'active', joined),
    user('EMP102', 'Kasun Silva', 'BR001', 'active', joined),
    user('EMP103', 'Amara Fernando', 'BR001', 'active', joined),
    user('EMP104', 'Ishara Mendis', 'BR001', 'pending', ago(95).toISOString()),
    user('EMP201', 'Dinesh Kumar', 'BR002', 'active', joined),
    user('EMP202', 'Farah Nazeer', 'BR002', 'active', joined),
    user('EMP203', 'Tharindu Bandara', 'BR002', 'deactivated', joined),
    user('EMP301', 'Sanjay de Silva', 'DP010', 'active', joined),
  ]

  const keys: BankKey[] = seedKeys.map((k) => ({
    code: k.code,
    name: k.name,
    unit: k.unit,
    status: 'active',
    dualGroup: k.dual ? `${k.unit}-vault` : null,
    holderId: null,
    heldSince: null,
    outSince: null,
    transferToId: null,
    transferSentAt: null,
    requestedById: null,
    createdAt: joined,
  }))

  keys.push({
    code: 'BR001-K001',
    name: 'Safe Deposit Room',
    unit: 'BR001',
    status: 'pending',
    dualGroup: null,
    holderId: null,
    heldSince: null,
    outSince: null,
    transferToId: null,
    transferSentAt: null,
    requestedById: 'EMP102',
    createdAt: ago(40).toISOString(),
  })

  const events: LogEvent[] = []
  const log = (e: Omit<LogEvent, 'id'>) => events.push({ ...e, id: `seed-${events.length + 1}` })

  const hold = (code: string, holderId: string, at: string) => {
    const key = keys.find((k) => k.code === code)!
    Object.assign(key, { holderId, heldSince: at, outSince: at })
    log({ at, type: 'checkout', actorId: holderId, keyCode: code, scanned: true })
  }

  hold('BR001-VLT-A', 'EMP101', recent('BR001', 150))
  hold('BR001-ENT-01', 'EMP102', recent('BR001', 180))
  hold('BR001-CSH-01', 'EMP103', recent('BR001', 120))
  hold('BR002-VLT-A', 'EMP201', recent('BR002', 160))
  hold('BR002-VLT-B', 'EMP202', recent('BR002', 155))
  hold('BR002-ENT-01', 'EMP201', ago(DAY + 120).toISOString())

  const offered = keys.find((k) => k.code === 'BR001-CSH-01')!
  // Offered just now, so there is time to try accepting it.
  offered.transferToId = 'EMP101'
  offered.transferSentAt = now.toISOString()
  log({ at: offered.transferSentAt, type: 'transfer-sent', actorId: 'EMP103', subjectId: 'EMP101', keyCode: offered.code })

  log({ at: ago(95).toISOString(), type: 'user-registered', actorId: 'EMP104', subjectId: 'EMP104' })
  log({ at: ago(40).toISOString(), type: 'key-requested', actorId: 'EMP102', keyCode: 'BR001-K001' })

  events.sort((a, b) => b.at.localeCompare(a.at))

  return { users, keys, events }
}
