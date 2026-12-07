import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Brand, Field } from '../components/ui'
import { DEMO_ACCOUNTS } from '../data/seed'
import { resetDemo, signIn } from '../data/store'

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-aside">
        <Brand />
        <div className="auth-pitch">
          <h2>Every key has a name against it.</h2>
          <p>Take and return keys, hand them over with both sides confirming, and see who is responsible.</p>
        </div>
        <span className="auth-pitch small">Demonstration only. Not a real banking system.</span>
      </aside>
      <main className="auth-main">{children}</main>
    </div>
  )
}

export function SignIn() {
  const navigate = useNavigate()
  const [staffNo, setStaffNo] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    const problem = signIn(staffNo, password)
    if (problem) setError(problem)
    else navigate('/')
  }

  return (
    <AuthLayout>
      <div className="auth-form">
        <div>
          <h1>Sign in</h1>
          <p className="muted">Use your staff ID and password.</p>
        </div>

        <form className="form" onSubmit={submit}>
          <Field label="Staff ID">
            <input
              className="input"
              value={staffNo}
              onChange={(e) => setStaffNo(e.target.value)}
              autoComplete="username"
              autoCapitalize="characters"
              required
            />
          </Field>
          <Field label="Password">
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="btn btn-primary btn-block">Sign in</button>
          <p className="small muted">
            New here? <Link to="/register">Request access</Link>
          </p>
        </form>

        <section className="demo">
          <h2>Demo accounts</h2>
          <div className="demo-list">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.staffNo}
                type="button"
                onClick={() => {
                  setStaffNo(a.staffNo)
                  setPassword(a.password)
                  setError('')
                }}
              >
                <span className="mono">{a.staffNo}</span>
                <span className="cell-sub">{a.label}</span>
              </button>
            ))}
          </div>
          <div className="demo-links">
            <Link to="/tags">Test QR codes</Link>
            <button
              type="button"
              onClick={() => {
                resetDemo()
                setError('')
                setNote('Demo data has been reset.')
              }}
            >
              Reset demo data
            </button>
          </div>
          {note && <p className="small muted">{note}</p>}
        </section>
      </div>
    </AuthLayout>
  )
}
