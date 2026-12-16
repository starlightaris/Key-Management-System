import { assignedKey } from '../data/rules'
import { useDB } from '../data/store'

/** Tick the employees of a branch a key is fixed to. */
export function AssignPeople({
  unit,
  value,
  onChange,
  keyCode,
}: {
  unit: string
  value: string[]
  onChange: (ids: string[]) => void
  /** The key being edited, so its own people are not counted as taken. */
  keyCode?: string
}) {
  const db = useDB()
  const people = db.users.filter((u) => u.role === 'employee' && u.status === 'active' && u.unit === unit)

  if (!people.length) return <p className="note">No active employees yet. Create employees first.</p>

  return (
    <fieldset className="assign-list">
      <legend>Assigned people</legend>
      {people.map((u) => {
        const other = assignedKey(db, u.id, keyCode)
        return (
        <label className="check" key={u.id}>
          <input
            type="checkbox"
            checked={value.includes(u.id)}
            disabled={!!other}
            onChange={(e) => onChange(e.target.checked ? [...value, u.id] : value.filter((id) => id !== u.id))}
          />
          {u.name} <span className="muted mono">{u.staffNo}</span>
          {other && <span className="muted"> · on {other.name}</span>}
        </label>
        )
      })}
      <p className="small muted">Each person can be on one key. A key can have several people.</p>
    </fieldset>
  )
}
