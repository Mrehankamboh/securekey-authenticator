import { ArrowRight, Fingerprint } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { BrandMark } from '@/components/BrandMark'
import { shake } from '@/utils/motion'
import { checkPassword } from '@/utils/password'

interface LockScreenProps {
  mode: 'setup' | 'unlock'
  busy: boolean
  error: string
  migrationCount: number
  /** Why the lock screen is in the way, such as an add form waiting for unlock. */
  notice?: string
  fingerprint?: boolean
  onFingerprint?: () => void
  onSubmit: (password: string) => void
}

const STRENGTH_STEPS = { 'Too short': 1, Weak: 1, Fair: 3, Strong: 4 } as const

export function LockScreen({ mode, busy, error, migrationCount, notice, fingerprint = false, onFingerprint, onSubmit }: LockScreenProps) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [localError, setLocalError] = useState('')
  const strength = checkPassword(password)
  const shownError = localError || error
  const steps = password ? STRENGTH_STEPS[strength.label] : 0
  const formRef = useRef<HTMLFormElement | null>(null)

  useEffect(() => {
    if (shownError) shake(formRef.current)
  }, [shownError])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mode === 'setup') {
      if (!strength.ok) {
        setLocalError(strength.message ?? 'Choose a stronger master password.')
        return
      }
      if (password !== confirm) {
        setLocalError('Passwords do not match.')
        return
      }
    } else if (!password) {
      setLocalError('Enter your master password.')
      return
    }
    setLocalError('')
    onSubmit(password)
    setPassword('')
    setConfirm('')
  }

  return (
    <div className="flex min-h-full items-center justify-center py-2">
      <form ref={formRef} className="sheet rim w-full max-w-[380px] px-5 pt-6 pb-5" onSubmit={submit} autoComplete="off">
        <div className="text-center">
          <div className="flex justify-center">
            <BrandMark size="lg" />
          </div>
          <h2 className="mt-4 text-[19px] font-semibold tracking-tight">
            {mode === 'setup' ? 'Create a master password' : 'Unlock SecureKey'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-[300px] text-[12.5px] leading-5 text-muted">
            {mode === 'setup'
              ? 'This password encrypts every account on this device. If you forget it, the accounts cannot be recovered. There is no reset.'
              : fingerprint
                ? 'Use your fingerprint or the master password. Codes stay hidden until SecureKey is unlocked.'
                : 'Enter the master password to see your codes. If it is forgotten, these accounts cannot be opened.'}
          </p>
        </div>

        <div className="mt-5 space-y-2.5">
          {mode === 'unlock' && fingerprint ? (
            <button type="button" disabled={busy} onClick={onFingerprint} className="btn btn-glass btn-lg w-full">
              <Fingerprint size={17} className="text-accent" aria-hidden="true" />
              {busy ? 'Waiting for your fingerprint…' : 'Unlock with fingerprint'}
            </button>
          ) : null}
          {notice ? (
            <p role="status" className="note">
              {notice}
            </p>
          ) : null}
          {mode === 'setup' && migrationCount > 0 ? (
            <p className="note">Accounts already on this device will be encrypted when you create the password.</p>
          ) : null}

          {mode === 'unlock' ? (
            <div className="relative">
              <label className="block">
                <span className="sr-only">Master password</span>
                <input
                  type="password"
                  value={password}
                  autoComplete="current-password"
                  spellCheck={false}
                  placeholder="Master password"
                  className="field h-10 rounded-full pr-12 pl-4 text-[14px]"
                  onChange={(event) => {
                    setPassword(event.target.value)
                    setLocalError('')
                  }}
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                aria-label={busy ? 'Unlocking…' : 'Unlock'}
                title="Unlock"
                className="btn-accent absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-full transition active:scale-95 disabled:opacity-60"
              >
                {busy ? (
                  <span className="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
                ) : (
                  <ArrowRight size={15} strokeWidth={2.6} aria-hidden="true" />
                )}
              </button>
            </div>
          ) : (
            <>
              <label className="block">
                <span className="field-label">Master password</span>
                <input
                  type="password"
                  value={password}
                  autoComplete="new-password"
                  spellCheck={false}
                  className="field h-9"
                  onChange={(event) => {
                    setPassword(event.target.value)
                    setLocalError('')
                  }}
                />
              </label>
              <div aria-live="polite">
                <div className="flex gap-1" aria-hidden="true">
                  {[1, 2, 3, 4].map((step) => (
                    <span
                      key={step}
                      className={
                        step <= steps
                          ? strength.ok
                            ? 'h-1 flex-1 rounded-full bg-good'
                            : 'h-1 flex-1 rounded-full bg-warn'
                          : 'h-1 flex-1 rounded-full bg-[var(--ring-track)]'
                      }
                    />
                  ))}
                </div>
                <p className={strength.ok ? 'mt-1.5 text-[11px] font-semibold text-good' : 'mt-1.5 text-[11px] font-semibold text-muted'}>
                  Strength: {password ? strength.label : 'Empty'}
                  {password && !strength.ok && strength.message ? <span className="font-normal"> · {strength.message}</span> : null}
                </p>
              </div>
              <label className="block">
                <span className="field-label">Confirm password</span>
                <input
                  type="password"
                  value={confirm}
                  autoComplete="new-password"
                  spellCheck={false}
                  className="field h-9"
                  onChange={(event) => {
                    setConfirm(event.target.value)
                    setLocalError('')
                  }}
                />
              </label>
            </>
          )}

          {shownError ? (
            <p role="alert" className="text-center text-[12.5px] leading-5 text-danger">
              {shownError}
            </p>
          ) : null}

          {mode === 'setup' ? (
            <button type="submit" disabled={busy} className="btn btn-accent btn-lg mt-1 w-full">
              {busy ? 'Encrypting…' : 'Create password'}
            </button>
          ) : null}
        </div>
      </form>
    </div>
  )
}
