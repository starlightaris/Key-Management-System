import { PageHead } from '../../components/ui'
import { useCurrentUser, useDB, useNow } from '../../data/store'
import { describeEvent, formatWhen } from '../../lib/format'

/** What happened to the keys assigned to this person, and any key they hold or are offered. */
export function History() {
  const db = useDB()
  const user = useCurrentUser()!
  const now = useNow()

  const mine = new Set(
    db.keys
      .filter((k) => k.assignedIds.includes(user.id) || k.holderId === user.id || k.transferToId === user.id)
      .map((k) => k.code),
  )
  const events = db.events.filter((e) => e.keyCode && mine.has(e.keyCode))

  return (
    <div className="page">
      <PageHead title="History" sub="Everything that has happened to your keys" />
      <div className="panel">
        {events.length === 0 ? (
          <p className="empty">Nothing yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Verified by</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td>
                    <span className="cell-title">{describeEvent(db, e)}</span>
                  </td>
                  <td data-label="Verified by">{e.scanned ? 'QR scan' : <span className="muted">—</span>}</td>
                  <td data-label="When">{formatWhen(e.at, now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
