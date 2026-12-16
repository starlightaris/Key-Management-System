import { Link, useSearchParams } from 'react-router-dom'
import { QrImage } from '../components/ui'
import { useCurrentUser, useDB } from '../data/store'
import { findUnit } from '../data/units'

/** Printable QR tags for every active key, or just one with ?code=. */
export function Tags() {
  const db = useDB()
  const user = useCurrentUser()
  const [params] = useSearchParams()
  const only = params.get('code')
  const keys = db.keys.filter(
    (k) =>
      k.status === 'active' && (!only || k.code === only) && (user?.role !== 'manager' || k.unit === user.unit),
  )

  return (
    <div className="sheet">
      <header className="page-head no-print">
        <div>
          <h1>{only ? 'QR tag' : 'Test QR codes'}</h1>
          <p>Scan from this screen with another device’s camera, or print and attach to the key.</p>
        </div>
        <div className="row-actions">
          <Link className="btn" to={user ? (user.role === 'employee' ? '/' : '/keys') : '/signin'}>
            Back
          </Link>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            Print
          </button>
        </div>
      </header>

      <div className="tags">
        {keys.map((k) => (
          <figure className="tag" key={k.code} style={{ margin: 0 }}>
            <QrImage code={k.code} />
            <strong>{k.name}</strong>
            <span className="small muted">{findUnit(k.unit).name}</span>
          </figure>
        ))}
      </div>
    </div>
  )
}
