/** admin is Head Office: sees everything, creates branch managers. */
export type Role = 'admin' | 'manager' | 'employee'
export type UserStatus = 'active' | 'deactivated'
export type KeyStatus = 'active' | 'retired'
/** What the person set out to do when they opened the scanner. */
export type Intent = 'take' | 'return'

export interface Unit {
  code: string
  name: string
}

export interface User {
  id: string
  name: string
  staffNo: string
  email: string
  unit: string
  password: string
  role: Role
  status: UserStatus
  createdAt: string
}

export interface BankKey {
  code: string
  name: string
  unit: string
  status: KeyStatus
  /** The people this key is fixed to. They can take it and hand it to each other directly. */
  assignedIds: string[]
  holderId: string | null
  /** When the current holder took responsibility. */
  heldSince: string | null
  transferToId: string | null
  /** When the pending handover was offered. It expires if not accepted in time. */
  transferSentAt: string | null
  /** A handover to someone not assigned to the key, waiting for the branch manager. */
  requestToId: string | null
  requestedAt: string | null
  createdAt: string
}

export type EventType =
  | 'checkout'
  | 'checkin'
  | 'transfer-sent'
  | 'transfer-accepted'
  | 'transfer-declined'
  | 'transfer-cancelled'
  | 'transfer-expired'
  | 'request-sent'
  | 'request-approved'
  | 'request-rejected'
  | 'request-cancelled'
  | 'key-registered'
  | 'key-assigned'
  | 'key-retired'
  | 'user-created'
  | 'user-deactivated'
  | 'user-reactivated'
  | 'password-changed'

export interface LogEvent {
  id: string
  at: string
  type: EventType
  actorId: string
  keyCode?: string
  /** The other person involved, if any. */
  subjectId?: string
  /** True when the person scanned the key's QR code to do this. */
  scanned?: boolean
}

export interface DB {
  users: User[]
  keys: BankKey[]
  events: LogEvent[]
}
