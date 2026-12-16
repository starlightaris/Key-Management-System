import {
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  UserCog,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { signOut, useCurrentUser, useDB } from '../data/store'
import { findUnit } from '../data/units'
import type { Intent } from '../data/types'
import { KeyView } from './KeyView'
import { Scanner } from './Scanner'
import { Brand, Dialog } from './ui'

const ScanContext = createContext<(intent: Intent) => void>(() => {})

/** Opens the QR scanner to take or return a key. */
export const useScan = () => useContext(ScanContext)

function ScanDialog({ intent, onClose }: { intent: Intent; onClose: () => void }) {
  const [code, setCode] = useState<string | null>(null)

  return (
    <Dialog title={intent === 'take' ? 'Take key' : 'Return key'} onClose={onClose}>
      {code ? (
        <>
          <KeyView code={code} intent={intent} onDone={onClose} />
          <button type="button" className="btn" onClick={() => setCode(null)}>
            Scan another
          </button>
        </>
      ) : (
        <Scanner onFound={setCode} />
      )}
    </Dialog>
  )
}

interface NavItem {
  to: string
  label: string
  short: string
  icon: LucideIcon
  count?: number
}

export function AppShell({ children }: { children: ReactNode }) {
  const user = useCurrentUser()!
  const db = useDB()
  const { pathname } = useLocation()
  const [scanning, setScanning] = useState<Intent | null>(null)
  const isEmployee = user.role === 'employee'
  const waiting = db.keys.filter((k) => k.status === 'active' && k.unit === user.unit && k.requestToId).length
  const account: NavItem = { to: '/account', label: 'Account', short: 'Account', icon: UserCog }

  const items: NavItem[] = !isEmployee
    ? [
        {
          to: '/',
          label: 'Overview',
          short: 'Overview',
          icon: LayoutDashboard,
          count: user.role === 'manager' ? waiting : 0,
        },
        { to: '/keys', label: 'Keys', short: 'Keys', icon: KeyRound },
        {
          to: '/users',
          label: user.role === 'manager' ? 'Employees' : 'People',
          short: user.role === 'manager' ? 'Staff' : 'People',
          icon: Users,
        },
        { to: '/activity', label: 'Activity log', short: 'Activity', icon: History },
        account,
      ]
    : [
        {
          to: '/',
          label: 'My keys',
          short: 'My keys',
          icon: KeyRound,
          count: db.keys.filter((k) => k.transferToId === user.id).length,
        },
        { to: '/history', label: 'History', short: 'History', icon: History },
        account,
      ]

  const link = (item: NavItem, label: string, size: number) => (
    <NavLink key={item.to} to={item.to} end>
      <item.icon size={size} />
      {label}
      {!!item.count && <span className="count">{item.count}</span>}
    </NavLink>
  )

  const signOutButton = (
    <button type="button" className="icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out">
      <LogOut size={18} />
    </button>
  )

  return (
    <ScanContext.Provider value={setScanning}>
      <div className="shell">
        <aside className="sidebar">
          <Brand />
          <nav className="nav">{items.map((i) => link(i, i.label, 18))}</nav>
          <div className="account">
            <div>
              <strong>{user.name}</strong>
              <span className="small muted">
                {user.role === 'admin'
                  ? 'Head Office'
                  : `${user.role === 'manager' ? 'Branch manager' : 'Employee'} · ${findUnit(user.unit).name}`}
              </span>
            </div>
            {signOutButton}
          </div>
        </aside>

        <header className="topbar">
          <Brand />
          {signOutButton}
        </header>

        <main className="main" key={pathname}>
          {children}
        </main>

        <nav className="tabbar">{items.map((i) => link(i, i.short, 24))}</nav>
      </div>
      {scanning && <ScanDialog intent={scanning} onClose={() => setScanning(null)} />}
    </ScanContext.Provider>
  )
}
