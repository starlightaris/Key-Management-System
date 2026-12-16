import { reviewRequest, userName } from '../data/rules'
import { run, useCurrentUser, useDB } from '../data/store'
import type { BankKey } from '../data/types'
import { formatWhen } from '../lib/format'
import { useToast } from './ui'

/** A handover to someone the key is not assigned to, waiting for the branch manager. */
export function TransferRequest({ item }: { item: BankKey }) {
  const db = useDB()
  const manager = useCurrentUser()!
  const toast = useToast()
  const decide = (approve: boolean) => toast(run((d) => reviewRequest(d, manager.id, item.code, approve)))

  return (
    <li className="row">
      <div className="row-main">
        <span className="cell-title">{item.name}</span>
        <span className="cell-sub">
          {userName(db, item.holderId)} wants to hand it to {userName(db, item.requestToId)}
        </span>
        <span className="cell-sub">
          Not assigned to this key · {item.requestedAt ? formatWhen(item.requestedAt) : ''}
        </span>
      </div>
      <div className="row-actions">
        <button type="button" className="btn btn-sm" onClick={() => decide(false)}>
          Reject
        </button>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => decide(true)}>
          Approve
        </button>
      </div>
    </li>
  )
}
