import { KeyRound, X } from 'lucide-react'
import QRCode from 'qrcode'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { isOverdue, transferDeadline, type Result } from '../data/rules'
import type { BankKey, UserStatus } from '../data/types'
import { qrPayload } from '../lib/qr'

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <KeyRound size={18} />
      </span>
      <span>
        KeyTrack
        <small>Demo Bank</small>
      </span>
    </div>
  )
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </header>
  )
}

type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral'

export const Badge = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={`badge badge-${tone}`}>{children}</span>
)

export function KeyBadge({ item, now }: { item: BankKey; now?: Date }) {
  if (item.status === 'pending') return <Badge tone="warn">Awaiting approval</Badge>
  if (item.status === 'rejected') return <Badge tone="neutral">Rejected</Badge>
  if (item.status === 'retired') return <Badge tone="neutral">Retired</Badge>
  if (isOverdue(item, now)) return <Badge tone="danger">Overdue</Badge>
  if (item.transferToId) return <Badge tone="warn">Transfer pending</Badge>
  if (item.holderId) return <Badge tone="info">Out of storage</Badge>
  return <Badge tone="ok">In storage</Badge>
}

/** Time left to accept a pending handover, ticking each second. */
export function TimeLeft({ item }: { item: BankKey }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const deadline = transferDeadline(item)
  if (!deadline) return null
  const seconds = Math.max(0, Math.ceil((deadline.getTime() - now) / 1000))
  return (
    <span className="countdown">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} left
    </span>
  )
}

export function UserBadge({ status }: { status: UserStatus }) {
  const map = {
    active: ['ok', 'Active'],
    pending: ['warn', 'Awaiting approval'],
    rejected: ['neutral', 'Rejected'],
    deactivated: ['neutral', 'Deactivated'],
  } as const
  const [tone, label] = map[status]
  return <Badge tone={tone}>{label}</Badge>
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}

export function Dialog({
  title,
  onClose,
  side,
  children,
}: {
  title: string
  onClose: () => void
  side?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className={side ? 'dialog dialog-side' : 'dialog'}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="dialog-head">
        <h2>{title}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>
  )
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T
  onChange: (value: T) => void
  items: { value: T; label: string; count?: number }[]
}) {
  return (
    <div className="tabs" role="tablist">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          onClick={() => onChange(item.value)}
        >
          {item.label}
          {!!item.count && <span className="count">{item.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function QrImage({ code }: { code: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    QRCode.toDataURL(qrPayload(code), { width: 600, margin: 2 }).then(setUrl)
  }, [code])
  return url ? <img src={url} alt={`QR code for ${code}`} /> : null
}

/* ---------- toast ---------- */

const ToastContext = createContext<(result: Result) => void>(() => {})

/** Shows the outcome of an action. */
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string; error: boolean; id: number } | null>(null)

  const show = useCallback((result: Result) => {
    setToast({ text: result.ok ? result.message : result.error, error: !result.ok, id: Date.now() })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite">
        {toast && <div className={toast.error ? 'toast toast-error' : 'toast'}>{toast.text}</div>}
      </div>
    </ToastContext.Provider>
  )
}
