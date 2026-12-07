import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Field } from '../components/ui'
import { register } from '../data/rules'
import { run } from '../data/store'
import { UNITS } from '../data/units'
import { AuthLayout } from './SignIn'

const EMPTY = { name: '', staffNo: '', email: '', unit: '', password: '', confirm: '' }

export function Register() {
  const [values, setValues] = useState(EMPTY)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const bind = (field: keyof typeof EMPTY) => ({
    className: 'input',
    required: true,
    value: values[field],
    onChange: (e: { target: { value: string } }) => setValues({ ...values, [field]: e.target.value }),
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (values.password !== values.confirm) return setError('The passwords do not match.')
    const result = run((db) => register(db, values))
    if (result.ok) setSent(true)
    else setError(result.error)
  }

  if (sent)
    return (
      <AuthLayout>
        <div className="auth-form">
          <h1>Waiting for approval</h1>
          <p className="muted">
            Your request has gone to Head Office. Once it is approved, sign in with staff ID{' '}
            <span className="mono">{values.staffNo.trim().toUpperCase()}</span> and your password.
          </p>
          <Link className="btn btn-primary" to="/signin">
            Back to sign in
          </Link>
        </div>
      </AuthLayout>
    )

  return (
    <AuthLayout>
      <div className="auth-form">
        <div>
          <h1>Request access</h1>
          <p className="muted">Head Office reviews every registration.</p>
        </div>
        <form className="form" onSubmit={submit}>
          <Field label="Employee name">
            <input {...bind('name')} autoComplete="name" />
          </Field>
          <Field label="Staff number">
            <input {...bind('staffNo')} placeholder="e.g. EMP105" autoCapitalize="characters" />
          </Field>
          <Field label="Staff email">
            <input {...bind('email')} type="email" autoComplete="email" />
          </Field>
          <Field label="Branch / department code">
            <select {...bind('unit')}>
              <option value="" disabled>
                Select
              </option>
              {UNITS.map((u) => (
                <option key={u.code} value={u.code}>
                  {u.code} · {u.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Password">
            <input {...bind('password')} type="password" autoComplete="new-password" minLength={8} />
          </Field>
          <Field label="Confirm password">
            <input {...bind('confirm')} type="password" autoComplete="new-password" />
          </Field>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="btn btn-primary btn-block">Send request</button>
          <p className="small muted">
            Already approved? <Link to="/signin">Sign in</Link>
          </p>
        </form>
      </div>
    </AuthLayout>
  )
}
