import { useState, type FormEvent } from 'react'
import { Field, PageHead, useToast } from '../components/ui'
import { changePassword, MIN_PASSWORD } from '../data/rules'
import { run, useCurrentUser } from '../data/store'
import { findUnit } from '../data/units'

const ROLES = { admin: 'Head Office', manager: 'Branch manager', employee: 'Employee' } as const

export function Account() {
  const user = useCurrentUser()!
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (next !== confirm) return setError('The new passwords do not match.')
    const result = run((d) => changePassword(d, user.id, current, next))
    if (!result.ok) return setError(result.error)
    toast(result)
    setError('')
    setCurrent('')
    setNext('')
    setConfirm('')
  }

  return (
    <div className="page">
      <PageHead title="Account" sub={`${user.name} · ${ROLES[user.role]}, ${findUnit(user.unit).name}`} />

      <section className="panel panel-pad form">
        <div>
          <span className="small muted">Staff ID</span>
          <p className="mono">{user.staffNo}</p>
        </div>
        <div>
          <span className="small muted">Email</span>
          <p>{user.email}</p>
        </div>
      </section>

      <form className="panel panel-pad form" onSubmit={submit}>
        <h2>Change password</h2>
        <Field label="Current password">
          <input
            className="input"
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
            required
          />
        </Field>
        <Field label="New password">
          <input
            className="input"
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            required
          />
        </Field>
        <Field label="Confirm new password">
          <input
            className="input"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            required
          />
        </Field>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div>
          <button className="btn btn-primary">Change password</button>
        </div>
      </form>
    </div>
  )
}
