import { ScanLine } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  acceptTransfer,
  assignKey,
  cancelRequest,
  cancelTransfer,
  checkIn,
  checkOut,
  declineTransfer,
  findKey,
  findUser,
  isPartner,
  keyConflict,
  requestTransfer,
  retireKey,
  sendTransfer,
  TRANSFER_MINUTES,
  transferCandidates,
  userName,
  type Result,
} from '../data/rules'
import { run, useCurrentUser, useDB, useNow } from '../data/store'
import type { DB, Intent, User } from '../data/types'
import { findUnit } from '../data/units'
import { describeEvent, formatWhen } from '../lib/format'
import { TransferRequest } from './Approvals'
import { AssignPeople } from './AssignPeople'
import { KeyBadge, QrImage, TimeLeft, useToast } from './ui'

interface Props {
  code: string
  /** Set once the tag has been scanned. Taking and returning need it. */
  intent?: Intent
  onScan?: (intent: Intent) => void
  onDone: () => void
}

export function KeyView({ code, intent, onScan, onDone }: Props) {
  const db = useDB()
  const user = useCurrentUser()!
  const now = useNow()
  const toast = useToast()
  const [error, setError] = useState('')
  const [choosing, setChoosing] = useState(false)
  const [toId, setToId] = useState('')
  const [editing, setEditing] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const key = findKey(db, code)

  if (!key)
    return (
      <p className="error" role="alert">
        This QR code doesn’t match a registered key.
      </p>
    )

  function act(action: (current: DB) => Result) {
    const result = run(action)
    if (!result.ok) return setError(result.error)
    toast(result)
    onDone()
  }

  const holder = findUser(db, key.holderId)
  const isStaff = user.role === 'employee'
  const canManage = user.role === 'manager' && user.unit === key.unit
  const mine = key.holderId === user.id
  const offeredToMe = key.transferToId === user.id
  const assigned = isPartner(key, user.id)
  const history = db.events.filter((e) => e.keyCode === key.code).slice(0, 8)
  const assignedPeople = key.assignedIds.map((id) => findUser(db, id)).filter((u): u is User => !!u)

  const scanButton = (label: string, next: Intent) => (
    <button type="button" className="btn btn-primary" onClick={() => onScan?.(next)}>
      <ScanLine size={18} /> {label}
    </button>
  )

  // Why the scanned key doesn't fit what the person chose to do, if it doesn't.
  let mismatch = ''
  if (isStaff && intent && !assigned && !mine && !offeredToMe) {
    // Say nothing about who has a key that isn't theirs.
    mismatch = `You are not assigned to ${key.name}.`
  } else if (intent === 'take') {
    if (mine) mismatch = 'You already have this key.'
    else if (holder && !offeredToMe) mismatch = `${holder.name} has this key. Ask them to transfer it to you.`
  } else if (intent === 'return') {
    if (offeredToMe) mismatch = 'This key is being offered to you. Use Take key to accept it.'
    else if (!holder) mismatch = 'This key is already in storage.'
    else if (!mine) mismatch = `${holder.name} has this key, so you can’t return it.`
  }

  const candidates = transferCandidates(db, key)
  const partners = candidates.filter((u) => isPartner(key, u.id))
  const others = candidates.filter((u) => !isPartner(key, u.id))
  const needsApproval = !!toId && !isPartner(key, toId)
  // Assigned partners who already have a key can't be sent another. Anyone else can still be
  // requested: the manager decides, and the one-key rule is checked when they approve.
  const option = (u: User) => {
    const clash = keyConflict(db, u.id, key)
    return (
      <option key={u.id} value={u.id} disabled={!!clash && isPartner(key, u.id)}>
        {u.name} · {u.staffNo}
        {clash && isPartner(key, u.id) ? ' (unavailable)' : ''}
      </option>
    )
  }

  let actions: ReactNode = null

  if (key.status !== 'active') {
    actions = <p className="note">This key is {key.status} and can’t be used.</p>
  } else if (isStaff && user.unit !== key.unit) {
    actions = <p className="note">Only {findUnit(key.unit).name} staff can handle this key.</p>
  } else if (isStaff && mismatch) {
    actions = <p className="note note-strong">{mismatch}</p>
  } else if (isStaff && choosing) {
    actions = (
      <div className="form">
        <label className="field">
          <span>Transfer to</span>
          {partners.length > 0 && (
            <span className="partner-note">Assigned to this key: {partners.map((u) => u.name).join(', ')}</span>
          )}
          <select className="input" value={toId} onChange={(e) => setToId(e.target.value)}>
            <option value="" disabled>
              Select a colleague
            </option>
            {partners.length > 0 && <optgroup label="Assigned to this key">{partners.map(option)}</optgroup>}
            {others.length > 0 && <optgroup label="Others (needs manager approval)">{others.map(option)}</optgroup>}
          </select>
        </label>
        <p className="small muted">
          {needsApproval
            ? 'This person is not assigned to this key, so your branch manager has to approve the handover first. You stay responsible meanwhile.'
            : `They have ${TRANSFER_MINUTES} minutes to scan the key and accept. You stay responsible until they do.`}
        </p>
        <div className="buttons">
          <button type="button" className="btn" onClick={() => setChoosing(false)}>
            Back
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!toId}
            onClick={() =>
              act((d) => (needsApproval ? requestTransfer(d, user.id, key.code, toId) : sendTransfer(d, user.id, key.code, toId)))
            }
          >
            {needsApproval ? 'Request approval' : 'Send transfer'}
          </button>
        </div>
      </div>
    )
  } else if (isStaff && mine && key.transferToId) {
    actions = (
      <>
        {intent === 'return' && <p className="note note-strong">Cancel the transfer before returning this key.</p>}
        <button type="button" className="btn" onClick={() => act((d) => cancelTransfer(d, user.id, key.code))}>
          Cancel transfer
        </button>
      </>
    )
  } else if (isStaff && mine && key.requestToId) {
    actions = (
      <>
        <p className="note">
          Waiting for your branch manager to approve handing this key to {userName(db, key.requestToId)}.
        </p>
        <div className="buttons">
          <button type="button" className="btn" onClick={() => act((d) => cancelRequest(d, user.id, key.code))}>
            Cancel request
          </button>
          {intent === 'return' ? (
            <button type="button" className="btn btn-primary" onClick={() => act((d) => checkIn(d, user.id, key.code))}>
              Return key
            </button>
          ) : (
            scanButton('Scan to return', 'return')
          )}
        </div>
      </>
    )
  } else if (isStaff && mine) {
    actions =
      intent === 'return' ? (
        <button type="button" className="btn btn-primary btn-lg" onClick={() => act((d) => checkIn(d, user.id, key.code))}>
          Return key
        </button>
      ) : (
        <div className="buttons">
          <button type="button" className="btn" onClick={() => setChoosing(true)}>
            Transfer
          </button>
          {scanButton('Scan to return', 'return')}
        </div>
      )
  } else if (isStaff && offeredToMe) {
    actions = (
      <div className="buttons">
        <button type="button" className="btn" onClick={() => act((d) => declineTransfer(d, user.id, key.code))}>
          Decline
        </button>
        {intent === 'take' ? (
          <button type="button" className="btn btn-primary" onClick={() => act((d) => acceptTransfer(d, user.id, key.code))}>
            Accept key
          </button>
        ) : (
          scanButton('Scan to accept', 'take')
        )}
      </div>
    )
  } else if (isStaff && !holder) {
    actions = !assigned ? (
      <p className="note">You are not assigned to this key. Ask your branch manager.</p>
    ) : intent === 'take' ? (
      <button type="button" className="btn btn-primary btn-lg" onClick={() => act((d) => checkOut(d, user.id, key.code))}>
        Take key
      </button>
    ) : (
      scanButton('Scan to take', 'take')
    )
  } else if (isStaff) {
    actions = <p className="note">Only {holder!.name} can hand this key over.</p>
  }

  return (
    <>
      <div className="key-title">
        <div>
          <h3>{key.name}</h3>
          <p className="muted small">{findUnit(key.unit).name}</p>
        </div>
        <KeyBadge item={key} />
      </div>

      {key.status === 'active' && (
        <div className="custody">
          <span className="small muted">Responsible</span>
          <strong>{holder ? (mine ? 'You' : holder.name) : 'No one'}</strong>
          <span className="small muted">
            {holder
              ? `${holder.staffNo} · since ${formatWhen(key.heldSince!, now)}`
              : `In storage at ${findUnit(key.unit).name}`}
          </span>
          {key.transferToId && (
            <p className="small">
              Offered to {offeredToMe ? 'you' : userName(db, key.transferToId)}, not yet accepted · <TimeLeft item={key} />
            </p>
          )}
          {key.requestToId && (
            <p className="small">Waiting for manager approval to hand it to {userName(db, key.requestToId)}</p>
          )}
        </div>
      )}

      <p className="small">
        <span className="muted">Assigned to </span>
        {assignedPeople.length
          ? assignedPeople.map((u) => (u.id === user.id ? 'you' : u.name)).join(', ')
          : 'nobody yet'}
      </p>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {actions}

      {canManage && key.status === 'active' && (
        <>
          {key.requestToId && (
            <ul className="panel list">
              <TransferRequest item={key} />
            </ul>
          )}

          {editing ? (
            <div className="form">
              <AssignPeople unit={key.unit} value={picked} onChange={setPicked} keyCode={key.code} />
              <div className="buttons">
                <button type="button" className="btn" onClick={() => setEditing(false)}>
                  Back
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => act((d) => assignKey(d, user.id, key.code, picked))}
                >
                  Save people
                </button>
              </div>
            </div>
          ) : (
            <div className="buttons">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setPicked(key.assignedIds)
                  setEditing(true)
                }}
              >
                Change people
              </button>
            </div>
          )}

          <div className="qr-block">
            <QrImage code={key.code} />
            <div className="form">
              <Link className="btn btn-sm" to={`/tags?code=${key.code}`}>
                Print QR tag
              </Link>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                disabled={!!key.holderId}
                title={key.holderId ? 'The key must be returned first' : undefined}
                onClick={() => {
                  if (window.confirm(`Retire ${key.name}? Its QR code will stop working.`))
                    act((d) => retireKey(d, user.id, key.code))
                }}
              >
                Retire key
              </button>
            </div>
          </div>
        </>
      )}

      {!intent && history.length > 0 && (
        <div>
          <h2>History</h2>
          <ul className="history">
            {history.map((e) => (
              <li key={e.id}>
                {describeEvent(db, e)}
                <span className="cell-sub">
                  {formatWhen(e.at, now)}
                  {e.scanned && ' · QR scanned'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}
