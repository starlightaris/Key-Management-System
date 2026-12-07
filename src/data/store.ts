/*
 * Stands in for a server. Data lives in localStorage, so it survives reloads and
 * stays in step across tabs. The signed-in user is per tab (sessionStorage), so
 * an admin and an employee can be open side by side.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { expireTransfers, type Result } from './rules'
import { createSeed } from './seed'
import type { DB, User } from './types'

const DB_KEY = 'keytrack.db.v3'
const SESSION_KEY = 'keytrack.session'

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function load(): DB {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) return JSON.parse(raw) as DB
  } catch {
    // Unreadable data is replaced with a fresh copy.
  }
  const fresh = createSeed()
  save(fresh)
  return fresh
}

function save(next: DB) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(next))
  } catch {
    // Storage can be unavailable in private windows; the demo still runs in memory.
  }
}

let db = load()
let sessionId = sessionStorage.getItem(SESSION_KEY)

/** Stands in for a server job: lapses handovers that were not accepted in time. */
function sweep() {
  const next = expireTransfers(db)
  if (next === db) return
  db = next
  save(db)
  emit()
}

sweep()
setInterval(sweep, 1000)

window.addEventListener('storage', (e) => {
  if (e.key !== DB_KEY) return
  db = load()
  emit()
})

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useDB = () => useSyncExternalStore(subscribe, () => db)

export function useCurrentUser(): User | null {
  const data = useDB()
  const id = useSyncExternalStore(subscribe, () => sessionId)
  const user = data.users.find((u) => u.id === id)
  return user && user.status === 'active' ? user : null
}

export function run(action: (current: DB) => Result): Result {
  sweep()
  const result = action(db)
  if (result.ok) {
    db = result.db
    save(db)
    emit()
  }
  return result
}

function setSession(id: string | null) {
  sessionId = id
  if (id) sessionStorage.setItem(SESSION_KEY, id)
  else sessionStorage.removeItem(SESSION_KEY)
  emit()
}

/** Returns an error message, or null when signed in. */
export function signIn(staffNo: string, password: string): string | null {
  const user = db.users.find((u) => u.staffNo === staffNo.trim().toUpperCase())
  if (!user || user.password !== password) return 'Staff ID or password is incorrect.'
  if (user.status === 'pending') return 'Your registration is still waiting for Head Office approval.'
  if (user.status === 'rejected') return 'Your registration was not approved. Contact Head Office.'
  if (user.status === 'deactivated') return 'This account has been deactivated.'
  setSession(user.id)
  return null
}

export const signOut = () => setSession(null)

export function resetDemo() {
  db = createSeed()
  save(db)
  setSession(null)
}

/** Re-renders each minute so relative times and overdue flags stay current. */
export function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const real = new Date()
  return real.getTime() - now.getTime() > 1000 ? real : now
}
