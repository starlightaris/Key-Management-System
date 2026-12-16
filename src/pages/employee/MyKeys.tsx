import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'
import { useState } from 'react'
import { useScan } from '../../components/AppShell'
import { KeyView } from '../../components/KeyView'
import { Dialog, KeyBadge, PageHead, TimeLeft, useToast } from '../../components/ui'
import { declineTransfer, userName } from '../../data/rules'
import { run, useCurrentUser, useDB, useNow } from '../../data/store'
import { findUnit } from '../../data/units'
import { formatWhen } from '../../lib/format'

export function MyKeys() {
  const db = useDB()
  const user = useCurrentUser()!
  const now = useNow()
  const scan = useScan()
  const toast = useToast()
  const [open, setOpen] = useState<string | null>(null)

  const held = db.keys.filter((k) => k.holderId === user.id)
  const offered = db.keys.filter((k) => k.transferToId === user.id)
  const assigned = db.keys.filter((k) => k.status === 'active' && k.assignedIds.includes(user.id))

  return (
    <div className="page">
      <PageHead title="My keys" sub={`${user.name} · ${findUnit(user.unit).name}`} />

      <div className="big-actions">
        <button type="button" className="big-btn big-btn-solid" onClick={() => scan('take')}>
          <ArrowUpFromLine size={36} aria-hidden />
          <strong>Take key</strong>
          <span>Scan to collect a key</span>
        </button>
        <button type="button" className="big-btn" onClick={() => scan('return')}>
          <ArrowDownToLine size={36} aria-hidden />
          <strong>Return key</strong>
          <span>Scan to put it back</span>
        </button>
      </div>

      {offered.length > 0 && (
        <section className="section">
          <h2>Waiting for you to accept</h2>
          <ul className="panel list">
            {offered.map((k) => (
              <li className="row" key={k.code}>
                <button type="button" className="row-main" onClick={() => setOpen(k.code)}>
                  <span className="cell-title">{k.name}</span>
                  <span className="cell-sub">
                    From {userName(db, k.holderId)} · <TimeLeft item={k} />
                  </span>
                </button>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => toast(run((d) => declineTransfer(d, user.id, k.code)))}
                  >
                    Decline
                  </button>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => scan('take')}>
                    Scan to accept
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <h2>Keys with you ({held.length})</h2>
        <div className="panel">
          {held.length === 0 ? (
            <p className="empty">
              You have no keys.{' '}
              {assigned.length
                ? `Assigned to you: ${assigned.map((k) => k.name).join(', ')}.`
                : 'No keys are assigned to you yet. Ask your branch manager.'}
            </p>
          ) : (
            <ul className="list">
              {held.map((k) => {
                // Tell the sender when their last handover lapsed.
                const latest = db.events.find((e) => e.keyCode === k.code)
                return (
                  <li className="row" key={k.code}>
                    <button type="button" className="row-main" onClick={() => setOpen(k.code)}>
                      <span className="cell-title">{k.name}</span>
                      <span className="cell-sub">
                        Since {formatWhen(k.heldSince!, now)}
                        {k.transferToId && (
                          <>
                            {' '}
                            · offered to {userName(db, k.transferToId)} · <TimeLeft item={k} />
                          </>
                        )}
                        {k.requestToId && ` · waiting for manager approval to hand to ${userName(db, k.requestToId)}`}
                        {latest?.type === 'transfer-expired' &&
                          ` · handover to ${userName(db, latest.subjectId)} expired`}
                      </span>
                    </button>
                    <KeyBadge item={k} />
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>

      {open && (
        <Dialog title="Key" side onClose={() => setOpen(null)}>
          <KeyView
            code={open}
            onDone={() => setOpen(null)}
            onScan={(intent) => {
              setOpen(null)
              scan(intent)
            }}
          />
        </Dialog>
      )}
    </div>
  )
}
