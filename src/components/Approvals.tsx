import { useState } from 'react'
import { manageUser, reviewKey, userName } from '../data/rules'
import { run, useCurrentUser, useDB } from '../data/store'
import type { BankKey, User } from '../data/types'
import { findUnit } from '../data/units'
import { formatWhen } from '../lib/format'
import { useToast } from './ui'

export function UserRequest({ person }: { person: User }) {
  const admin = useCurrentUser()!
  const toast = useToast()
  const decide = (action: 'approve' | 'reject') => toast(run((d) => manageUser(d, admin.id, person.id, action)))

  return (
    <li className="row">
      <div className="row-main">
        <span className="cell-title">{person.name}</span>
        <span className="cell-sub">
          New user · <span className="mono">{person.staffNo}</span> · {findUnit(person.unit).name}
        </span>
        <span className="cell-sub">
          {person.email} · {formatWhen(person.createdAt)}
        </span>
      </div>
      <div className="row-actions">
        <button type="button" className="btn btn-sm" onClick={() => decide('reject')}>
          Reject
        </button>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => decide('approve')}>
          Approve
        </button>
      </div>
    </li>
  )
}

export function KeyRequest({ item }: { item: BankKey }) {
  const db = useDB()
  const admin = useCurrentUser()!
  const toast = useToast()
  const [dual, setDual] = useState(false)
  const decide = (approve: boolean) => toast(run((d) => reviewKey(d, admin.id, item.code, approve, dual)))

  return (
    <li className="row">
      <div className="row-main">
        <span className="cell-title">{item.name}</span>
        <span className="cell-sub">
          New key · <span className="mono">{item.code}</span> · {findUnit(item.unit).name}
        </span>
        <span className="cell-sub">
          Requested by {userName(db, item.requestedById)} · {formatWhen(item.createdAt)}
        </span>
      </div>
      <div className="row-actions">
        <label className="check">
          <input type="checkbox" checked={dual} onChange={(e) => setDual(e.target.checked)} />
          Vault key
        </label>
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
