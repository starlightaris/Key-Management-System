import branches from './branches.json'
import type { Unit } from './types'

/** Used for every branch. A key still out after this is overdue. */
const CLOSING_TIME = '17:00'

/** Branches from the bank's list, keyed by abbreviation. */
export const UNITS: Unit[] = Object.entries(branches).map(([code, name]) => ({ code, name, closes: CLOSING_TIME }))

/** Admins belong here. It is not a branch, so it cannot be picked. */
export const HEAD_OFFICE: Unit = { code: 'HO', name: 'Head Office', closes: CLOSING_TIME }

const byCode = new Map([HEAD_OFFICE, ...UNITS].map((u) => [u.code, u]))

export function findUnit(code: string): Unit {
  return byCode.get(code) ?? { code, name: code, closes: CLOSING_TIME }
}
