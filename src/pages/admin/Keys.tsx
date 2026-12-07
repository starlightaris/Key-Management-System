import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { KeyRequest } from '../../components/Approvals'
import { KeyTable } from '../../components/KeyTable'
import { KeyView } from '../../components/KeyView'
import { Dialog, Field, PageHead, Tabs, useToast } from '../../components/ui'
import { addKey, userName } from '../../data/rules'
import { run, useCurrentUser, useDB } from '../../data/store'
import { UNITS } from '../../data/units'

function RegisterKey({ onClose }: { onClose: () => void }) {
  const admin = useCurrentUser()!
  const toast = useToast()
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('')
  const [dual, setDual] = useState(false)
  const [error, setError] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    const result = run((d) => addKey(d, admin.id, { name, unit, dual }))
    if (!result.ok) return setError(result.error)
    toast(result)
    onClose()
  }

  return (
    <Dialog title="Register key" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="Key name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </Field>
        <Field label="Branch">
          <select className="input" value={unit} onChange={(e) => setUnit(e.target.value)} required>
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
        <label className="check">
          <input type="checkbox" checked={dual} onChange={(e) => setDual(e.target.checked)} />
          Vault key (one person can’t hold two vault keys of a branch)
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary">Register</button>
      </form>
    </Dialog>
  )
}

export function Keys() {
  const db = useDB()
  const [tab, setTab] = useState<'all' | 'requests'>('all')
  const [search, setSearch] = useState('')
  const [unit, setUnit] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const requests = db.keys.filter((k) => k.status === 'pending')
  const query = search.trim().toLowerCase()
  const keys = db.keys.filter(
    (k) =>
      (k.status === 'active' || k.status === 'retired') &&
      (!unit || k.unit === unit) &&
      (!query || `${k.name} ${k.code} ${k.holderId ? userName(db, k.holderId) : ''}`.toLowerCase().includes(query)),
  )

  return (
    <div className="page">
      <PageHead title="Keys" sub="Register keys, print QR tags and trace custody">
        <div className="row-actions">
          <Link className="btn" to="/tags">
            QR tags
          </Link>
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            <Plus size={18} /> Register key
          </button>
        </div>
      </PageHead>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'all', label: 'All keys' },
          { value: 'requests', label: 'Requests', count: requests.length },
        ]}
      />

      {tab === 'all' ? (
        <section className="section">
          <div className="toolbar">
            <input
              className="input search"
              type="search"
              placeholder="Search key, code or holder"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search keys"
            />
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
          </div>
          <div className="panel">
            <KeyTable keys={keys} onOpen={setOpen} showUnit empty="No keys match." />
          </div>
        </section>
      ) : (
        <div className="panel">
          {requests.length === 0 ? (
            <p className="empty">No key requests waiting.</p>
          ) : (
            <ul className="list">
              {requests.map((k) => (
                <KeyRequest key={k.code} item={k} />
              ))}
            </ul>
          )}
        </div>
      )}

      {open && (
        <Dialog title="Key" side onClose={() => setOpen(null)}>
          <KeyView code={open} onDone={() => setOpen(null)} />
        </Dialog>
      )}
      {adding && <RegisterKey onClose={() => setAdding(false)} />}
    </div>
  )
}
