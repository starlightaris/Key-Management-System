import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { ToastProvider } from './components/ui'
import { useCurrentUser } from './data/store'
import { Activity } from './pages/admin/Activity'
import { Keys } from './pages/admin/Keys'
import { Overview } from './pages/admin/Overview'
import { Users } from './pages/admin/Users'
import { BranchKeys } from './pages/employee/BranchKeys'
import { MyKeys } from './pages/employee/MyKeys'
import { Requests } from './pages/employee/Requests'
import { Register } from './pages/Register'
import { SignIn } from './pages/SignIn'
import { Tags } from './pages/Tags'

function SignedIn() {
  const user = useCurrentUser()
  if (!user) return <Navigate to="/signin" replace />

  return (
    <AppShell key={user.id}>
      <Routes>
        {user.role === 'admin' ? (
          <>
            <Route path="/" element={<Overview />} />
            <Route path="/keys" element={<Keys />} />
            <Route path="/users" element={<Users />} />
            <Route path="/activity" element={<Activity />} />
          </>
        ) : (
          <>
            <Route path="/" element={<MyKeys />} />
            <Route path="/branch" element={<BranchKeys />} />
            <Route path="/requests" element={<Requests />} />
          </>
        )}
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
          <Route path="/register" element={<Register />} />
          <Route path="/tags" element={<Tags />} />
          <Route path="*" element={<SignedIn />} />
        </Routes>
      </HashRouter>
    </ToastProvider>
  )
}
