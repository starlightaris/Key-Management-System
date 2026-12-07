import {
  FilePlus2,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Users,
  Vault,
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
  const isAdmin = user.role === 'admin'

  const items: NavItem[] = isAdmin
    ? [
        { to: '/', label: 'Overview', short: 'Overview', icon: LayoutDashboard },
        {
          to: '/keys',
          label: 'Keys',
          short: 'Keys',
          icon: KeyRound,
          count: db.keys.filter((k) => k.status === 'pending').length,
        },
        {
          to: '/users',
          label: 'Users',
          short: 'Users',
          icon: Users,
          count: db.users.filter((u) => u.status === 'pending').length,
        },
        { to: '/activity', label: 'Activity log', short: 'Activity', icon: History },
      ]
    : [
        {
          to: '/',
          label: 'My keys',
          short: 'My keys',
          icon: KeyRound,
          count: db.keys.filter((k) => k.transferToId === user.id).length,
        },
        { to: '/branch', label: 'Branch keys', short: 'Branch', icon: Vault },
        { to: '/requests', label: 'Request a key', short: 'Request', icon: FilePlus2 },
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
              <span className="small muted">{findUnit(user.unit).name}</span>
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
