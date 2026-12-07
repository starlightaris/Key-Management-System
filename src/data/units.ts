import type { Unit } from './types'

export const UNITS: Unit[] = [
  { code: 'BR001', name: 'Main Street Branch', closes: '17:00' },
  { code: 'BR002', name: 'Lakeside Branch', closes: '17:00' },
  { code: 'DP010', name: 'IT Department', closes: '18:00' },
]

export const HEAD_OFFICE: Unit = { code: 'HO000', name: 'Head Office', closes: '18:00' }

export function findUnit(code: string): Unit {
  return [...UNITS, HEAD_OFFICE].find((u) => u.code === code) ?? { code, name: code, closes: '17:00' }
}
