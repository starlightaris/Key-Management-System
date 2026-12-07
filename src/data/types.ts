export type Role = 'admin' | 'employee'
export type UserStatus = 'pending' | 'active' | 'rejected' | 'deactivated'
export type KeyStatus = 'pending' | 'active' | 'rejected' | 'retired'
/** What the person set out to do when they opened the scanner. */
export type Intent = 'take' | 'return'

export interface Unit {
  code: string
  name: string
  /** Closing time, HH:mm. A key still out after this is overdue. */
  closes: string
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
  /** Keys sharing a group can never be held by the same person. */
  dualGroup: string | null
  holderId: string | null
  /** When the current holder took responsibility. */
  heldSince: string | null
  /** When the key last left storage. Transfers do not reset it. */
  outSince: string | null
  transferToId: string | null
  /** When the pending handover was offered. It expires if not accepted in time. */
  transferSentAt: string | null
  requestedById: string | null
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
  | 'key-requested'
  | 'key-registered'
  | 'key-approved'
  | 'key-rejected'
  | 'key-retired'
  | 'user-registered'
  | 'user-approved'
  | 'user-rejected'
  | 'user-deactivated'
  | 'user-reactivated'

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
