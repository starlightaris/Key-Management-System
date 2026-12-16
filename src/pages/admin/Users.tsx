import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Dialog, Field, PageHead, UserBadge, useToast } from '../../components/ui'
import { createEmployee, createManager, manageUser, MIN_PASSWORD, type UserAction } from '../../data/rules'
import { run, useCurrentUser, useDB } from '../../data/store'
import type { Role } from '../../data/types'
import { findUnit, UNITS } from '../../data/units'

/** A short password to hand over. The person changes it after signing in. */
const suggestPassword = () => `Key-${Math.random().toString(36).slice(2, 8)}${Math.floor(Math.random() * 90 + 10)}`

function CreatePerson({ role, onClose }: { role: 'employee' | 'manager'; onClose: () => void }) {
  const actor = useCurrentUser()!
  const toast = useToast()
  const [values, setValues] = useState({ name: '', staffNo: '', email: '', unit: '', password: suggestPassword() })
  const [error, setError] = useState('')

  const bind = (field: keyof typeof values) => ({
    className: 'input',
    required: true,
    value: values[field],
    onChange: (e: { target: { value: string } }) => setValues({ ...values, [field]: e.target.value }),
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    const result = run((d) =>
      role === 'manager' ? createManager(d, actor.id, values) : createEmployee(d, actor.id, values),
    )
    if (!result.ok) return setError(result.error)
    toast(result)
    onClose()
  }

  return (
    <Dialog title={role === 'manager' ? 'Create branch manager' : 'Create employee'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="Name">
          <input {...bind('name')} autoComplete="off" autoFocus />
        </Field>
        <Field label="Staff number">
          <input {...bind('staffNo')} placeholder={role === 'manager' ? 'e.g. MGR102' : 'e.g. EMP105'} autoCapitalize="characters" />
        </Field>
        <Field label="Staff email">
          <input {...bind('email')} type="email" />
        </Field>
        {role === 'manager' ? (
          <Field label="Branch">
            <select {...bind('unit')}>
              <option value="" disabled>
                Select
              </option>
              {UNITS.map((u) => (
                <option key={u.code} value={u.code}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <p className="small muted">Branch: {findUnit(actor.unit).name}</p>
        )}
        <Field label="Starting password">
          <input {...bind('password')} className="input mono" minLength={MIN_PASSWORD} autoComplete="off" />
        </Field>
        <p className="small muted">Give this to the person. They can change it from Account after signing in.</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary">Create account</button>
      </form>
    </Dialog>
  )
}

const ROLE_LABEL: Record<Role, string> = { admin: 'Head Office', manager: 'Branch manager', employee: 'Employee' }

export function Users() {
  const db = useDB()
  const actor = useCurrentUser()!
  const toast = useToast()
  const isManager = actor.role === 'manager'
  const [search, setSearch] = useState('')
  const [unit, setUnit] = useState('')
  const [adding, setAdding] = useState(false)

  const query = search.trim().toLowerCase()
  const people = db.users.filter(
    (u) =>
      u.role !== 'admin' &&
      (isManager ? u.role === 'employee' && u.unit === actor.unit : true) &&
      (!unit || u.unit === unit) &&
      (!query || `${u.name} ${u.staffNo} ${u.email}`.toLowerCase().includes(query)),
  )

  /** Managers switch employees on and off. Head Office does the same for managers. */
  const canChange = (role: Role) => (isManager ? role === 'employee' : role === 'manager')
  const change = (id: string, action: UserAction) => toast(run((d) => manageUser(d, actor.id, id, action)))

  return (
    <div className="page">
      <PageHead
        title={isManager ? 'Employees' : 'People'}
        sub={isManager ? `Accounts for ${findUnit(actor.unit).name}` : 'Branch managers and employees, view only except managers'}
      >
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          <Plus size={18} /> {isManager ? 'Create employee' : 'Create branch manager'}
        </button>
      </PageHead>

      <section className="section">
        <div className="toolbar">
          <input
            className="input search"
            type="search"
            placeholder="Search name, staff ID or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search people"
          />
          {!isManager && (
            <select
              className="input"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              aria-label="Filter by branch"
            >
              <option value="">All branches</option>
              {UNITS.map((u) => (
                <option key={u.code} value={u.code}>
                  {u.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="panel">
          {people.length === 0 ? (
            <p className="empty">No one matches.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  {!isManager && <th>Role</th>}
                  <th>Branch</th>
                  <th>Key</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {people.map((u) => {
                  const keyNames = db.keys.filter((k) => k.holderId === u.id).map((k) => k.name)
                  return (
                    <tr key={u.id}>
                      <td>
                        <span className="cell-title">{u.name}</span>
                        <span className="cell-sub">
                          <span className="mono">{u.staffNo}</span> · {u.email}
                        </span>
                      </td>
                      {!isManager && <td data-label="Role">{ROLE_LABEL[u.role]}</td>}
                      <td data-label="Branch">{findUnit(u.unit).name}</td>
                      <td data-label="Key">{keyNames.length ? keyNames.join(', ') : <span className="muted">—</span>}</td>
                      <td data-label="Status">
                        <UserBadge status={u.status} />
                      </td>
                      <td className="actions">
                        {canChange(u.role) &&
                          (u.status === 'active' ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => change(u.id, 'deactivate')}
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button type="button" className="btn btn-sm" onClick={() => change(u.id, 'reactivate')}>
                              Reactivate
                            </button>
                          ))}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {adding && <CreatePerson role={isManager ? 'employee' : 'manager'} onClose={() => setAdding(false)} />}
    </div>
  )
}
