import { useState } from 'react'
import { Link } from 'react-router-dom'
import { KeyRequest, UserRequest } from '../../components/Approvals'
import { KeyTable } from '../../components/KeyTable'
import { KeyView } from '../../components/KeyView'
import { Dialog, PageHead } from '../../components/ui'
import { isOverdue } from '../../data/rules'
import { useDB, useNow } from '../../data/store'
import { UNITS } from '../../data/units'
import { describeEvent, formatWhen } from '../../lib/format'

export function Overview() {
  const db = useDB()
  const now = useNow()
  const [unit, setUnit] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const active = db.keys.filter((k) => k.status === 'active')
  const out = active.filter((k) => k.holderId)
  const overdue = out.filter((k) => isOverdue(k, now))
  const transfers = out.filter((k) => k.transferToId)
  const newUsers = db.users.filter((u) => u.status === 'pending')
  const newKeys = db.keys.filter((k) => k.status === 'pending')

  // Overdue first, then longest held.
  const holdings = out
    .filter((k) => !unit || k.unit === unit)
    .sort(
      (a, b) =>
        Number(isOverdue(b, now)) - Number(isOverdue(a, now)) || a.heldSince!.localeCompare(b.heldSince!),
    )

  const figures = [
    { label: 'Out of storage', value: out.length },
    { label: 'In storage', value: active.length - out.length },
    { label: 'Pending transfers', value: transfers.length },
    { label: 'Overdue', value: overdue.length, alert: overdue.length > 0 },
  ]

  return (
    <div className="page">
      <PageHead title="Overview" sub="Key custody across all branches" />

      <div className="panel figures">
        {figures.map((f) => (
          <div key={f.label} className={f.alert ? 'figure figure-alert' : 'figure'}>
            <strong>{f.value}</strong>
            <span>{f.label}</span>
          </div>
        ))}
      </div>

      {newUsers.length + newKeys.length > 0 && (
        <section className="section">
          <h2>Needs your approval</h2>
          <ul className="panel list">
            {newUsers.map((u) => (
              <UserRequest key={u.id} person={u} />
            ))}
            {newKeys.map((k) => (
              <KeyRequest key={k.code} item={k} />
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Who holds what</h2>
          <div className="toolbar">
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
        </div>
        <div className="panel">
          <KeyTable keys={holdings} onOpen={setOpen} showUnit empty="Every key is in storage." />
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Recent activity</h2>
          <Link className="small" to="/activity">
            View all
          </Link>
        </div>
        <ul className="panel list">
          {db.events.slice(0, 5).map((e) => (
            <li className="row" key={e.id}>
              <span className="row-main">{describeEvent(db, e)}</span>
              <span className="small muted">{formatWhen(e.at, now)}</span>
            </li>
          ))}
        </ul>
      </section>

      {open && (
        <Dialog title="Key" side onClose={() => setOpen(null)}>
          <KeyView code={open} onDone={() => setOpen(null)} />
        </Dialog>
      )}
    </div>
  )
}
