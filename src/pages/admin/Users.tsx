import { useState } from 'react'
import { UserRequest } from '../../components/Approvals'
import { PageHead, Tabs, UserBadge, useToast } from '../../components/ui'
import { manageUser, type UserAction } from '../../data/rules'
import { run, useCurrentUser, useDB } from '../../data/store'
import { findUnit, UNITS } from '../../data/units'

export function Users() {
  const db = useDB()
  const admin = useCurrentUser()!
  const toast = useToast()
  const [tab, setTab] = useState<'all' | 'requests'>('all')
  const [search, setSearch] = useState('')
  const [unit, setUnit] = useState('')

  const requests = db.users.filter((u) => u.status === 'pending')
  const query = search.trim().toLowerCase()
  const people = db.users.filter(
    (u) =>
      u.role === 'employee' &&
      (u.status === 'active' || u.status === 'deactivated') &&
      (!unit || u.unit === unit) &&
      (!query || `${u.name} ${u.staffNo} ${u.email}`.toLowerCase().includes(query)),
  )

  const change = (id: string, action: UserAction) => toast(run((d) => manageUser(d, admin.id, id, action)))

  return (
    <div className="page">
      <PageHead title="Users" sub="Approve registrations and control access" />

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'all', label: 'All users' },
          { value: 'requests', label: 'Registrations', count: requests.length },
        ]}
      />

      {tab === 'all' ? (
        <section className="section">
          <div className="toolbar">
            <input
              className="input search"
              type="search"
              placeholder="Search name, staff ID or email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search users"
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
            {people.length === 0 ? (
              <p className="empty">No users match.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Branch / department</th>
                    <th>Keys held</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {people.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <span className="cell-title">{u.name}</span>
                        <span className="cell-sub">
                          <span className="mono">{u.staffNo}</span> · {u.email}
                        </span>
                      </td>
                      <td data-label="Branch">{findUnit(u.unit).name}</td>
                      <td data-label="Keys held">{db.keys.filter((k) => k.holderId === u.id).length}</td>
                      <td data-label="Status">
                        <UserBadge status={u.status} />
                      </td>
                      <td className="actions">
                        {u.status === 'active' ? (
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
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      ) : (
        <div className="panel">
          {requests.length === 0 ? (
            <p className="empty">No registrations waiting.</p>
          ) : (
            <ul className="list">
              {requests.map((u) => (
                <UserRequest key={u.id} person={u} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
