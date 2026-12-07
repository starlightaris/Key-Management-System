import { userName } from '../data/rules'
import { useDB, useNow } from '../data/store'
import type { BankKey } from '../data/types'
import { findUnit } from '../data/units'
import { formatWhen } from '../lib/format'
import { KeyBadge } from './ui'

export function KeyTable({
  keys,
  onOpen,
  showUnit,
  empty,
}: {
  keys: BankKey[]
  onOpen: (code: string) => void
  showUnit?: boolean
  empty: string
}) {
  const db = useDB()
  const now = useNow()

  if (!keys.length) return <p className="empty">{empty}</p>

  return (
    <table className="table">
      <thead>
        <tr>
          <th>Key</th>
          {showUnit && <th>Branch / department</th>}
          <th>Responsible</th>
          <th>Since</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {keys.map((k) => (
          <tr key={k.code} className="clickable" onClick={() => onOpen(k.code)}>
            <td>
              <button type="button" className="link-btn">
                {k.name}
              </button>
              <span className="cell-sub mono">{k.code}</span>
            </td>
            {showUnit && <td data-label="Branch">{findUnit(k.unit).name}</td>}
            <td data-label="Responsible">{k.holderId ? userName(db, k.holderId) : <span className="muted">—</span>}</td>
            <td data-label="Since">
              {k.heldSince ? formatWhen(k.heldSince, now) : <span className="muted">—</span>}
            </td>
            <td data-label="Status">
              <KeyBadge item={k} now={now} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
