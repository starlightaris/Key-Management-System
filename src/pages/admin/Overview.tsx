import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TransferRequest } from '../../components/Approvals'
import { KeyTable } from '../../components/KeyTable'
import { KeyView } from '../../components/KeyView'
import { Dialog, PageHead } from '../../components/ui'
import { useCurrentUser, useDB, useNow } from '../../data/store'
import { findUnit, UNITS } from '../../data/units'
import { eventUnit } from '../../lib/csv'
import { describeEvent, formatWhen } from '../../lib/format'

export function Overview() {
  const db = useDB()
  const user = useCurrentUser()!
  const now = useNow()
  const isManager = user.role === 'manager'
  const [unit, setUnit] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  // A manager sees their own branch. Head Office sees every branch, for audit.
  const active = db.keys.filter((k) => k.status === 'active' && (!isManager || k.unit === user.unit))
  const out = active.filter((k) => k.holderId)
  const transfers = out.filter((k) => k.transferToId)
  const requests = isManager ? active.filter((k) => k.requestToId) : []

  // Longest held first.
  const holdings = out
    .filter((k) => !unit || k.unit === unit)
    .sort((a, b) => a.heldSince!.localeCompare(b.heldSince!))

  const figures = [
    { label: 'In use', value: out.length },
    { label: 'In storage', value: active.length - out.length },
    { label: 'Pending transfers', value: transfers.length },
    ...(isManager ? [{ label: 'Awaiting your approval', value: requests.length }] : []),
  ]

  return (
    <div className="page">
      <PageHead title="Overview" sub={isManager ? `Key custody at ${findUnit(user.unit).name}` : 'Key custody across all branches, view only'} />

      <div className="panel figures">
        {figures.map((f) => (
          <div key={f.label} className="figure">
            <strong>{f.value}</strong>
            <span>{f.label}</span>
          </div>
        ))}
      </div>

      {requests.length > 0 && (
        <section className="section">
          <h2>Needs your approval</h2>
          <ul className="panel list">
            {requests.map((k) => (
              <TransferRequest key={k.code} item={k} />
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Who holds what</h2>
          {!isManager && (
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
          )}
        </div>
        <div className="panel">
          <KeyTable keys={holdings} onOpen={setOpen} showUnit={!isManager} empty="Every key is in storage." />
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
          {db.events
            .filter((e) => !isManager || eventUnit(db, e) === user.unit)
            .slice(0, 5)
            .map((e) => (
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
