import { Download } from 'lucide-react'
import { useState } from 'react'
import { PageHead } from '../../components/ui'
import { findKey } from '../../data/rules'
import { useDB, useNow } from '../../data/store'
import { findUnit, UNITS } from '../../data/units'
import { downloadCsv, eventUnit, logToCsv } from '../../lib/csv'
import { describeEvent, formatWhen } from '../../lib/format'

export function Activity() {
  const db = useDB()
  const now = useNow()
  const [search, setSearch] = useState('')
  const [unit, setUnit] = useState('')

  const query = search.trim().toLowerCase()
  const rows = db.events
    .map((e) => {
      const key = e.keyCode ? findKey(db, e.keyCode) : undefined
      return { event: e, key, unit: eventUnit(db, e), text: describeEvent(db, e) }
    })
    .filter(
      (r) => (!unit || r.unit === unit) && (!query || `${r.text} ${r.key?.code ?? ''}`.toLowerCase().includes(query)),
    )

  /** Exports what is on screen, so the search and branch filters apply. */
  function exportLog() {
    const today = new Date().toLocaleDateString('en-CA')
    const csv = logToCsv(
      db,
      rows.map((r) => r.event),
    )
    downloadCsv(`key-log-${unit || 'all'}-${today}.csv`, csv)
  }

  return (
    <div className="page">
      <PageHead title="Activity log" sub="A read-only record of every action">
        <button type="button" className="btn" onClick={exportLog} disabled={rows.length === 0}>
          <Download size={18} /> Export CSV
        </button>
      </PageHead>

      <section className="section">
        <div className="toolbar">
          <input
            className="input search"
            type="search"
            placeholder="Search person or key"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search activity"
          />
          <select
            className="input"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            aria-label="Filter by branch"
          >
            <option value="">All branches</option>
            {UNITS.map((u) => (
              <option key={u.code} value={u.code}>
                {u.name}
              </option>
            ))}
          </select>
        </div>

        <div className="panel">
          {rows.length === 0 ? (
            <p className="empty">Nothing to show.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Branch / department</th>
                  <th>Verified by</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ event, key, unit: code, text }) => (
                  <tr key={event.id}>
                    <td>
                      <span className="cell-title">{text}</span>
                      {key && <span className="cell-sub mono">{key.code}</span>}
                    </td>
                    <td data-label="Branch">{findUnit(code).name}</td>
                    <td data-label="Verified by">
                      {event.scanned ? 'QR scan' : <span className="muted">—</span>}
                    </td>
                    <td data-label="When">{formatWhen(event.at, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  )
}
