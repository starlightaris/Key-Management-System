import { ScanLine } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  acceptTransfer,
  cancelTransfer,
  checkIn,
  checkOut,
  declineTransfer,
  dualConflict,
  findKey,
  findUser,
  retireKey,
  sendTransfer,
  TRANSFER_MINUTES,
  transferCandidates,
  userName,
  type Result,
} from '../data/rules'
import { run, useCurrentUser, useDB, useNow } from '../data/store'
import type { DB, Intent } from '../data/types'
import { findUnit } from '../data/units'
import { describeEvent, formatWhen } from '../lib/format'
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
  const key = findKey(db, code)

  if (!key)
    return (
      <p className="error" role="alert">
        No key is registered with the code <span className="mono">{code}</span>.
      </p>
    )

  function act(action: (current: DB) => Result) {
    const result = run(action)
    if (!result.ok) return setError(result.error)
    toast(result)
    onDone()
  }

  const holder = findUser(db, key.holderId)
  const isAdmin = user.role === 'admin'
  const mine = key.holderId === user.id
  const offeredToMe = key.transferToId === user.id
  const history = db.events.filter((e) => e.keyCode === key.code).slice(0, 8)

  const scanButton = (label: string, next: Intent) => (
    <button type="button" className="btn btn-primary" onClick={() => onScan?.(next)}>
      <ScanLine size={18} /> {label}
    </button>
  )

  // Why the scanned key doesn't fit what the person chose to do, if it doesn't.
  let mismatch = ''
  if (intent === 'take') {
    if (mine) mismatch = 'You already have this key.'
    else if (holder && !offeredToMe) mismatch = `${holder.name} has this key. Ask them to transfer it to you.`
  } else if (intent === 'return') {
    if (offeredToMe) mismatch = 'This key is being offered to you. Use Take key to accept it.'
    else if (!holder) mismatch = 'This key is already in storage.'
    else if (!mine) mismatch = `${holder.name} has this key, so you can’t return it.`
  }

  let actions: ReactNode = null

  if (key.status === 'pending') {
    actions = <p className="note">This key is waiting for Head Office approval. Its QR code is not active yet.</p>
  } else if (key.status !== 'active') {
    actions = <p className="note">This key is {key.status} and can’t be used.</p>
  } else if (!isAdmin && user.unit !== key.unit) {
    actions = <p className="note">Only {findUnit(key.unit).name} staff can handle this key.</p>
  } else if (!isAdmin && mismatch) {
    actions = <p className="note note-strong">{mismatch}</p>
  } else if (!isAdmin && choosing) {
    actions = (
      <div className="form">
        <label className="field">
          <span>Transfer to</span>
          <select className="input" value={toId} onChange={(e) => setToId(e.target.value)}>
            <option value="" disabled>
              Select a colleague
            </option>
            {transferCandidates(db, key).map((u) => {
              const clash = dualConflict(db, u.id, key)
              return (
                <option key={u.id} value={u.id} disabled={!!clash}>
                  {u.name} · {u.staffNo}
                  {clash ? ` (has ${clash.name})` : ''}
                </option>
              )
            })}
          </select>
        </label>
        <p className="small muted">
          They have {TRANSFER_MINUTES} minutes to scan the key and accept. You stay responsible until they do.
        </p>
        <div className="buttons">
          <button type="button" className="btn" onClick={() => setChoosing(false)}>
            Back
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!toId}
            onClick={() => act((d) => sendTransfer(d, user.id, key.code, toId))}
          >
            Send transfer
          </button>
        </div>
      </div>
    )
  } else if (!isAdmin && mine && key.transferToId) {
    actions = (
      <>
        {intent === 'return' && <p className="note note-strong">Cancel the transfer before returning this key.</p>}
        <button type="button" className="btn" onClick={() => act((d) => cancelTransfer(d, user.id, key.code))}>
          Cancel transfer
        </button>
      </>
    )
  } else if (!isAdmin && mine) {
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
  } else if (!isAdmin && offeredToMe) {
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
  } else if (!isAdmin && !holder) {
    actions =
      intent === 'take' ? (
        <button type="button" className="btn btn-primary btn-lg" onClick={() => act((d) => checkOut(d, user.id, key.code))}>
          Take key
        </button>
      ) : (
        scanButton('Scan to take', 'take')
      )
  } else if (!isAdmin) {
    actions = <p className="note">Only {holder!.name} can hand this key over.</p>
  }

  return (
    <>
      <div className="key-title">
        <div>
          <h3>{key.name}</h3>
          <p className="muted small">
            <span className="mono">{key.code}</span> · {findUnit(key.unit).name}
            {key.dualGroup && ' · Dual custody'}
          </p>
        </div>
        <KeyBadge item={key} now={now} />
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
        </div>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {actions}

      {isAdmin && key.status === 'active' && (
        <>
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
