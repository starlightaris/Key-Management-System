import { findKey, findUser } from '../data/rules'
import type { DB, LogEvent } from '../data/types'
import { findUnit } from '../data/units'
import { describeEvent } from './format'

const HEADINGS = [
  'Date',
  'Time',
  'Event',
  'Key code',
  'Key name',
  'Branch / department',
  'Done by',
  'Done by staff ID',
  'Other person',
  'Other person staff ID',
  'Verified by',
]

const pad = (n: number) => String(n).padStart(2, '0')

function cell(value: string) {
  // Names and key names are typed by users. A leading = + - @ would run as a formula in Excel.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

/** The branch an event belongs to: the key's, otherwise that of the person affected. */
export function eventUnit(db: DB, event: LogEvent) {
  const key = event.keyCode ? findKey(db, event.keyCode) : undefined
  return key?.unit ?? findUser(db, event.subjectId ?? event.actorId)?.unit ?? ''
}

export function logToCsv(db: DB, events: LogEvent[]) {
  const rows = events.map((event) => {
    const at = new Date(event.at)
    const key = event.keyCode ? findKey(db, event.keyCode) : undefined
    const actor = findUser(db, event.actorId)
    const other = event.subjectId !== event.actorId ? findUser(db, event.subjectId) : undefined
    return [
      `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
      `${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`,
      describeEvent(db, event),
      event.keyCode ?? '',
      key?.name ?? '',
      findUnit(eventUnit(db, event)).name,
      // Nobody expires a handover; the system does.
      event.type === 'transfer-expired' ? 'System' : (actor?.name ?? ''),
      event.type === 'transfer-expired' ? '' : (actor?.staffNo ?? ''),
      other?.name ?? '',
      other?.staffNo ?? '',
      event.scanned ? 'QR scan' : '',
    ]
  })
  return [HEADINGS, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')
}

export function downloadCsv(filename: string, csv: string) {
  // The byte order mark makes Excel read the file as UTF-8.
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
