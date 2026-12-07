import { useState } from 'react'
import { useScan } from '../../components/AppShell'
import { KeyTable } from '../../components/KeyTable'
import { KeyView } from '../../components/KeyView'
import { Dialog, PageHead } from '../../components/ui'
import { useCurrentUser, useDB } from '../../data/store'
import { findUnit } from '../../data/units'

export function BranchKeys() {
  const db = useDB()
  const user = useCurrentUser()!
  const scan = useScan()
  const [open, setOpen] = useState<string | null>(null)
  const keys = db.keys.filter((k) => k.unit === user.unit && k.status === 'active')

  return (
    <div className="page">
      <PageHead title="Branch keys" sub={`Who has what at ${findUnit(user.unit).name}`} />
      <div className="panel">
        <KeyTable keys={keys} onOpen={setOpen} empty="No keys are registered for your branch yet." />
      </div>
      {open && (
        <Dialog title="Key" side onClose={() => setOpen(null)}>
          <KeyView
            code={open}
            onDone={() => setOpen(null)}
            onScan={(intent) => {
              setOpen(null)
              scan(intent)
            }}
          />
        </Dialog>
      )}
    </div>
  )
}
