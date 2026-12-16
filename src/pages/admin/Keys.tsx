import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AssignPeople } from '../../components/AssignPeople'
import { KeyTable } from '../../components/KeyTable'
import { KeyView } from '../../components/KeyView'
import { Dialog, Field, PageHead, useToast } from '../../components/ui'
import { createKey, userName } from '../../data/rules'
import { run, useCurrentUser, useDB } from '../../data/store'
import { findUnit, UNITS } from '../../data/units'

function CreateKey({ onClose }: { onClose: () => void }) {
  const manager = useCurrentUser()!
  const toast = useToast()
  const [name, setName] = useState('')
  const [assignedIds, setAssignedIds] = useState<string[]>([])
  const [error, setError] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    const result = run((d) => createKey(d, manager.id, { name, assignedIds }))
    if (!result.ok) return setError(result.error)
    toast(result)
    onClose()
  }

  return (
    <Dialog title="Create key" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Field label="Key name">
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Records Room"
            required
            autoFocus
          />
        </Field>
        <p className="small muted">Branch: {findUnit(manager.unit).name}</p>
        <AssignPeople unit={manager.unit} value={assignedIds} onChange={setAssignedIds} />
        <p className="small muted">Only these people can take the key and hand it to each other directly.</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary">Create key</button>
      </form>
    </Dialog>
  )
}

export function Keys() {
  const db = useDB()
  const user = useCurrentUser()!
  const isManager = user.role === 'manager'
  const [search, setSearch] = useState('')
  const [unit, setUnit] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const query = search.trim().toLowerCase()
  const keys = db.keys.filter(
    (k) =>
      (!isManager || k.unit === user.unit) &&
      (!unit || k.unit === unit) &&
      (!query ||
        `${k.name} ${k.holderId ? userName(db, k.holderId) : ''} ${k.assignedIds.map((id) => userName(db, id)).join(' ')}`
          .toLowerCase()
          .includes(query)),
  )

  return (
    <div className="page">
      <PageHead
        title="Keys"
        sub={isManager ? `Create keys and choose who they are assigned to at ${findUnit(user.unit).name}` : 'Every key, view only'}
      >
        {isManager && (
          <div className="row-actions">
            <Link className="btn" to="/tags">
              QR tags
            </Link>
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
              <Plus size={18} /> Create key
            </button>
          </div>
        )}
      </PageHead>

      <section className="section">
        <div className="toolbar">
          <input
            className="input search"
            type="search"
            placeholder="Search key, holder or assigned person"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search keys"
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
          <KeyTable keys={keys} onOpen={setOpen} showUnit={!isManager} empty="No keys match." />
        </div>
      </section>

      {open && (
        <Dialog title="Key" side onClose={() => setOpen(null)}>
          <KeyView code={open} onDone={() => setOpen(null)} />
        </Dialog>
      )}
      {adding && <CreateKey onClose={() => setAdding(false)} />}
    </div>
  )
}
