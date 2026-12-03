import { Fingerprint, LockKeyhole } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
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

const fieldClass =
  'w-full rounded-2xl border border-line bg-ink/80 px-3.5 py-2.5 text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] outline-none focus:border-accent/60'

export function LockScreen({ mode, busy, error, migrationCount, notice, fingerprint = false, onFingerprint, onSubmit }: LockScreenProps) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [localError, setLocalError] = useState('')
  const strength = checkPassword(password)
  const shownError = localError || error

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
    <div className="flex min-h-full items-center py-1">
    <form className="glass w-full space-y-3.5 rounded-3xl px-4 py-5" onSubmit={submit} autoComplete="off">
      <div className="text-center">
        <div className="lock-orb">
          <LockKeyhole size={26} strokeWidth={2.1} aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-lg font-semibold tracking-tight">
          {mode === 'setup' ? 'Create a master password' : 'Unlock SecureKey'}
        </h2>
        <p className="mt-1.5 text-xs leading-5 text-muted">
          {mode === 'setup'
            ? 'This password encrypts every account on this device. If you forget it, the accounts cannot be recovered. There is no reset.'
            : fingerprint
              ? 'Place your finger on the sensor, or enter the master password. Login codes stay hidden until SecureKey is unlocked.'
              : 'Enter the master password to open your accounts. Forgetting it means those accounts cannot be opened. Login codes stay hidden until SecureKey is unlocked.'}
        </p>
      </div>
      {mode === 'unlock' && fingerprint ? (
        <button
          type="button"
          disabled={busy}
          onClick={onFingerprint}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-accent/35 bg-accent/10 px-3 py-2.5 text-sm font-semibold transition duration-200 hover:bg-accent/16 focus-visible:outline-white disabled:opacity-60"
        >
          <Fingerprint size={16} aria-hidden="true" />
          {busy ? 'Waiting for your fingerprint…' : 'Unlock with fingerprint'}
        </button>
      ) : null}
      {notice ? (
        <p role="status" className="rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-xs leading-5">
          {notice}
        </p>
      ) : null}
      {mode === 'setup' && migrationCount > 0 ? (
        <p className="rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-xs leading-5">
          Accounts already on this device will be encrypted when you create the password.
        </p>
      ) : null}
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium text-muted">Master password</span>
        <input
          type="password"
          value={password}
          autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
          spellCheck={false}
          className={fieldClass}
          onChange={(event) => {
            setPassword(event.target.value)
            setLocalError('')
          }}
        />
      </label>
      {mode === 'setup' ? (
        <>
          <p className={strength.ok ? 'text-[11px] text-accent' : 'text-[11px] text-warn'} aria-live="polite">
            Strength: {password ? strength.label : 'Empty'}
          </p>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted">Confirm password</span>
            <input
              type="password"
              value={confirm}
              autoComplete="new-password"
              spellCheck={false}
              className={fieldClass}
              onChange={(event) => {
                setConfirm(event.target.value)
                setLocalError('')
              }}
            />
          </label>
        </>
      ) : null}
      {shownError ? (
        <p role="alert" className="text-xs leading-5 text-danger">
          {shownError}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="inline-flex w-full items-center justify-center rounded-2xl bg-accent px-3 py-2.5 text-sm font-semibold text-ink shadow-[0_10px_24px_rgba(62,224,176,0.22)] transition duration-200 hover:brightness-110 focus-visible:outline-white disabled:opacity-60"
      >
        {busy ? (mode === 'setup' ? 'Encrypting…' : 'Unlocking…') : mode === 'setup' ? 'Create password' : 'Unlock'}
      </button>
    </form>
    </div>
  )
}
