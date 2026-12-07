import { useState, type FormEvent } from 'react'
import { Field, KeyBadge, PageHead, Badge, useToast } from '../../components/ui'
import { addKey } from '../../data/rules'
import { run, useCurrentUser, useDB } from '../../data/store'
import { findUnit, UNITS } from '../../data/units'
import { formatWhen } from '../../lib/format'

export function Requests() {
  const db = useDB()
  const user = useCurrentUser()!
  const toast = useToast()
  const [name, setName] = useState('')
  const [unit, setUnit] = useState(user.unit)

  const mine = db.keys
    .filter((k) => k.requestedById === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  function submit(e: FormEvent) {
    e.preventDefault()
    const result = run((d) => addKey(d, user.id, { name, unit }))
    toast(result)
    if (result.ok) setName('')
  }

  return (
    <div className="page">
      <PageHead title="Request a key" sub="The QR code starts working once Head Office approves." />

      <form className="panel panel-pad form" onSubmit={submit}>
        <Field label="Key name">
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Records Room"
            required
          />
        </Field>
        <Field label="Branch / department">
          <select className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
            {UNITS.map((u) => (
              <option key={u.code} value={u.code}>
                {u.code} · {u.name}
              </option>
            ))}
          </select>
        </Field>
        <div>
          <button className="btn btn-primary">Send request</button>
        </div>
      </form>

      <section className="section">
        <h2>Your requests</h2>
        <div className="panel">
          {mine.length === 0 ? (
            <p className="empty">You haven’t requested any keys.</p>
          ) : (
            <ul className="list">
              {mine.map((k) => (
                <li className="row" key={k.code}>
                  <div className="row-main">
                    <span className="cell-title">{k.name}</span>
                    <span className="cell-sub">
                      {findUnit(k.unit).name} · {formatWhen(k.createdAt)}
                    </span>
                  </div>
                  {k.status === 'active' ? <Badge tone="ok">Approved</Badge> : <KeyBadge item={k} />}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
