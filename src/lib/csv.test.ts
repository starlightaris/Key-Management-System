import { describe, expect, it } from 'vitest'
import { createSeed } from '../data/seed'
import { logToCsv } from './csv'

describe('log export', () => {
  const db = createSeed(new Date(2026, 5, 15, 11, 0))

  it('writes a heading row and one row per event', () => {
    const lines = logToCsv(db, db.events).split('\r\n')
    expect(lines).toHaveLength(db.events.length + 1)
    expect(lines[0]).toContain('"Done by staff ID"')
  })

  it('names both people in a handover', () => {
    const offer = db.events.find((e) => e.type === 'transfer-sent')!
    const row = logToCsv(db, [offer]).split('\r\n')[1]
    expect(row).toContain('"Amara Fernando","EMP103","Nadia Perera","EMP101"')
  })

  it('neutralises spreadsheet formulas and escapes quotes', () => {
    const risky = {
      ...db,
      keys: db.keys.map((k) => (k.code === 'BR001-ATM-01' ? { ...k, name: '=HYPERLINK("x")' } : k)),
    }
    const row = logToCsv(risky, [
      { id: '1', at: new Date().toISOString(), type: 'checkout', actorId: 'EMP102', keyCode: 'BR001-ATM-01' },
    ]).split('\r\n')[1]
    expect(row).toContain(`"'=HYPERLINK(""x"")"`)
  })
})
