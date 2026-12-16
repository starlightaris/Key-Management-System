import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { ToastProvider } from './components/ui'
import { useCurrentUser } from './data/store'
import { Activity } from './pages/admin/Activity'
import { Keys } from './pages/admin/Keys'
import { Overview } from './pages/admin/Overview'
import { Users } from './pages/admin/Users'
import { History } from './pages/employee/History'
import { MyKeys } from './pages/employee/MyKeys'
import { Account } from './pages/Account'
import { SignIn } from './pages/SignIn'
import { Tags } from './pages/Tags'

function SignedIn() {
  const user = useCurrentUser()
  if (!user) return <Navigate to="/signin" replace />

  return (
    <AppShell key={user.id}>
      <Routes>
        {user.role === 'employee' ? (
          <>
            <Route path="/" element={<MyKeys />} />
            <Route path="/history" element={<History />} />
          </>
        ) : (
          <>
            <Route path="/" element={<Overview />} />
            <Route path="/keys" element={<Keys />} />
            <Route path="/users" element={<Users />} />
            <Route path="/activity" element={<Activity />} />
          </>
        )}
        <Route path="/account" element={<Account />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  )
}

export function App() {
  return (
    <ToastProvider>
      <HashRouter>
        <Routes>
          <Route path="/signin" element={<SignIn />} />
          <Route path="/tags" element={<Tags />} />
          <Route path="*" element={<SignedIn />} />
        </Routes>
      </HashRouter>
    </ToastProvider>
  )
}
