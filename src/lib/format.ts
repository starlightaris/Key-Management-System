import { findKey, userName } from '../data/rules'
import type { DB, LogEvent } from '../data/types'

const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

export function formatWhen(iso: string, now = new Date()) {
  const date = new Date(iso)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (date.toDateString() === now.toDateString()) return `Today, ${time.format(date)}`
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday, ${time.format(date)}`
  return `${day.format(date)}, ${time.format(date)}`
}

export function describeEvent(db: DB, event: LogEvent) {
  const actor = userName(db, event.actorId)
  const other = userName(db, event.subjectId)
  const key = event.keyCode ? (findKey(db, event.keyCode)?.name ?? event.keyCode) : ''

  switch (event.type) {
    case 'checkout':
      return `${actor} took ${key}`
    case 'checkin':
      return `${actor} returned ${key}`
    case 'transfer-sent':
      return `${actor} offered ${key} to ${other}`
    case 'transfer-accepted':
      return `${actor} accepted ${key} from ${other}`
    case 'transfer-declined':
      return `${actor} declined ${key} from ${other}`
    case 'transfer-cancelled':
      return `${actor} cancelled the transfer of ${key} to ${other}`
    case 'transfer-expired':
      return `The handover of ${key} from ${actor} to ${other} expired`
    case 'request-sent':
      return `${actor} asked the branch manager to hand ${key} to ${other}`
    case 'request-approved':
      return `${actor} approved the handover of ${key} to ${other}`
    case 'request-rejected':
      return `${actor} rejected the handover of ${key} to ${other}`
    case 'request-cancelled':
      return `${actor} cancelled the request to hand ${key} to ${other}`
    case 'key-registered':
      return `${actor} created ${key}`
    case 'key-assigned':
      return `${actor} changed who ${key} is assigned to`
    case 'key-retired':
      return `${actor} retired ${key}`
    case 'user-created':
      return `${actor} created the account for ${other}`
    case 'user-deactivated':
      return `${actor} deactivated ${other}`
    case 'user-reactivated':
      return `${actor} reactivated ${other}`
    case 'password-changed':
      return `${actor} changed their password`
  }
}
