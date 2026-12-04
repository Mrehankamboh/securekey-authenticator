import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { rememberBackup } from '@/services/backup-stamp'
import { BackupError, backupService } from '@/services/backup.service'
import { allowClipboardClearing } from '@/services/clipboard.client'
import { FingerprintError, fingerprintService } from '@/services/fingerprint.service'
import { VaultWriteError } from '@/services/storage.service'
import { VaultError, vaultService } from '@/services/vault.service'
import { mergeAccounts } from '@/services/account-organize'
import { saveSettings } from '@/services/settings.service'
import type { AppSettings, AutoLockMinutes, ClipboardSeconds, CodeStyle, ThemeChoice } from '@/services/settings.service'
import type { AccountRecord } from '@/types/account'
import { checkPassword } from '@/utils/password'

interface SettingsPanelProps {
  settings: AppSettings
  accounts: AccountRecord[]
  onSettings: (next: AppSettings) => void
  onRestore: (accounts: AccountRecord[]) => Promise<void>
  section?: 'full' | 'backup'
}

export function SettingsPanel({ settings, accounts, onSettings, onRestore, section = 'full' }: SettingsPanelProps) {
  const [masterForBackup, setMasterForBackup] = useState('')
  const [backupPassword, setBackupPassword] = useState('')
  const [backupConfirm, setBackupConfirm] = useState('')
  const [restorePassword, setRestorePassword] = useState('')
  const [restoreFile, setRestoreFile] = useState<unknown>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [clipboardBlocked, setClipboardBlocked] = useState(false)
  const [fingerprintVersion, setFingerprintVersion] = useState(0)

  useEffect(() => {
    const permissions = globalThis.chrome?.permissions
    if (settings.clipboardSeconds === 0 || !permissions?.contains) return
    let active = true
    void permissions.contains({ permissions: ['clipboardWrite'] }).then((granted) => {
      if (active) setClipboardBlocked(!granted)
    })
    return () => {
      active = false
    }
  }, [settings.clipboardSeconds])

  async function chooseClipboard(seconds: ClipboardSeconds) {
    // Ask first, while Chrome still sees the user's change as a gesture.
    const granted = seconds === 0 ? true : await allowClipboardClearing()
    setClipboardBlocked(!granted)
    await update({ clipboardSeconds: seconds })
  }

  async function allowClipboard() {
    if (await allowClipboardClearing()) setClipboardBlocked(false)
  }

  async function update(patch: Partial<AppSettings>) {
    const next = { ...settings, ...patch }
    onSettings(await saveSettings(next))
  }

  async function exportBackup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!checkPassword(backupPassword).ok) {
      setError(checkPassword(backupPassword).message ?? 'Choose a stronger backup password.')
      return
    }
    if (backupPassword !== backupConfirm) {
      setError('Backup passwords do not match.')
      return
    }
    if (!masterForBackup) {
      setError('Enter your master password to download a backup.')
      return
    }
    setBusy(true)
    try {
      const file = await backupService.createVerifiedBackup(masterForBackup, backupPassword)
      downloadBackup(file)
      await rememberBackup(file.createdAt)
      setMasterForBackup('')
      setBackupPassword('')
      setBackupConfirm('')
      setMessage('Encrypted backup downloaded. It does not include a readable secret.')
    } catch (reason) {
      setError(reason instanceof BackupError ? reason.message : 'The backup could not be created.')
    } finally {
      setBusy(false)
    }
  }

  async function restoreBackup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!restoreFile) {
      setError('Choose a backup file.')
      return
    }
    setBusy(true)
    try {
      const incoming = await backupService.openBackup(restoreFile, restorePassword)
      const merged = mergeAccounts(accounts, incoming)
      await onRestore(merged.accounts)
      await rememberBackup()
      setRestorePassword('')
      setRestoreFile(null)
      setMessage(`Restored ${incoming.length - merged.duplicates} account${incoming.length - merged.duplicates === 1 ? '' : 's'}. ${merged.duplicates} duplicate${merged.duplicates === 1 ? '' : 's'} skipped.`)
    } catch (reason) {
      setError(knownError(reason, 'The backup could not be restored.'))
    } finally {
      setBusy(false)
    }
  }

  const backup = (
    <div className="space-y-5">
      <section>
        <h2 className="section-title">Download an encrypted backup</h2>
        <form className="card" onSubmit={(event) => void exportBackup(event)} autoComplete="off">
          <div className="set-block space-y-2.5">
            <p className="text-[12.5px] leading-5 text-muted">
              The file is locked with its own backup password. Your master password is checked first, so an unlocked browser alone cannot export your accounts.
            </p>
            <input className={fieldClass} type="password" value={masterForBackup} placeholder="Master password" aria-label="Master password" autoComplete="current-password" onChange={(event) => setMasterForBackup(event.target.value)} />
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input className={fieldClass} type="password" value={backupPassword} placeholder="Backup password" aria-label="Backup password" autoComplete="new-password" onChange={(event) => setBackupPassword(event.target.value)} />
              <input className={fieldClass} type="password" value={backupConfirm} placeholder="Confirm backup password" aria-label="Confirm backup password" autoComplete="new-password" onChange={(event) => setBackupConfirm(event.target.value)} />
            </div>
            <div className="flex justify-end pt-1">
              <button type="submit" disabled={busy} className="btn btn-accent">
                Download encrypted backup
              </button>
            </div>
          </div>
        </form>
      </section>
      <section>
        <h2 className="section-title">Restore from a backup</h2>
        <form className="card" onSubmit={(event) => void restoreBackup(event)} autoComplete="off">
          <div className="set-block space-y-2.5">
            <p className="text-[12.5px] leading-5 text-muted">Accounts from the file are added to this vault. Accounts that are already here are skipped.</p>
            <input
              className="block w-full text-[12.5px] text-muted file:mr-3 file:h-8 file:rounded-full file:border-0 file:bg-[var(--glass-control)] file:px-3.5 file:text-[12.5px] file:font-semibold file:text-text file:shadow-[inset_0_0_0_1px_var(--hairline)] hover:file:bg-[var(--glass-control-hover)]"
              type="file"
              accept="application/json,.json"
              aria-label="Backup file"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) return
                void file.text().then((text) => {
                  try {
                    setRestoreFile(JSON.parse(text) as unknown)
                    setError('')
                  } catch {
                    setRestoreFile(null)
                    setError('The backup file is damaged.')
                  }
                })
              }}
            />
            <input className={fieldClass} type="password" value={restorePassword} placeholder="Backup password" aria-label="Backup file password" autoComplete="current-password" onChange={(event) => setRestorePassword(event.target.value)} />
            <div className="flex justify-end pt-1">
              <button type="submit" disabled={busy} className="btn btn-glass">
                Restore backup
              </button>
            </div>
          </div>
        </form>
      </section>
      {message ? <p role="status" className="note">{message}</p> : null}
      {error ? <p role="alert" className="text-[12.5px] leading-5 font-medium text-danger">{error}</p> : null}
    </div>
  )

  if (section === 'backup') return <div className="max-w-2xl">{backup}</div>

  return (
    <div className="max-w-2xl space-y-5">
      <section>
        <h2 className="section-title">Appearance</h2>
        <div className="card">
          <SettingRow label="Theme">
            <select
              aria-label="Theme"
              className={selectClass}
              value={settings.theme}
              onChange={(event) => void update({ theme: event.target.value as ThemeChoice })}
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </SettingRow>
          <SettingRow label="Code style" detail="How the digits of a code are spaced.">
            <select
              aria-label="Code style"
              className={selectClass}
              value={settings.codeStyle}
              onChange={(event) => void update({ codeStyle: event.target.value as CodeStyle })}
            >
              <option value="grouped">123 456</option>
              <option value="plain">123456</option>
            </select>
          </SettingRow>
        </div>
      </section>

      <section>
        <h2 className="section-title">Security</h2>
        <div className="card">
          <SettingRow label="Auto-lock" detail="Locks after this long without use.">
            <select
              aria-label="Auto-lock"
              className={selectClass}
              value={settings.autoLockMinutes}
              onChange={(event) => void update({ autoLockMinutes: Number(event.target.value) as AutoLockMinutes })}
            >
              <option value={1}>1 minute</option>
              <option value={5}>5 minutes</option>
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
            </select>
          </SettingRow>
          <SettingRow
            label="Clear copied codes"
            detail={settings.clipboardSeconds > 0 ? 'Clearing empties the clipboard, even if you copied something else since.' : 'Copied codes stay on the clipboard.'}
          >
            <select
              aria-label="Clear copied codes"
              className={selectClass}
              value={settings.clipboardSeconds}
              onChange={(event) => void chooseClipboard(Number(event.target.value) as ClipboardSeconds)}
            >
              <option value={0}>Never</option>
              <option value={15}>After 15 seconds</option>
              <option value={30}>After 30 seconds</option>
              <option value={60}>After 60 seconds</option>
            </select>
          </SettingRow>
          {clipboardBlocked && settings.clipboardSeconds > 0 ? (
            <div role="alert" className="set-block flex items-center justify-between gap-3 text-[12.5px] leading-5 text-danger">
              <span>Chrome has not allowed SecureKey to clear the clipboard, so copied codes stay there.</span>
              <button type="button" className="btn btn-sm btn-glass" onClick={() => void allowClipboard()}>
                Allow
              </button>
            </div>
          ) : null}
          <FingerprintSetting key={fingerprintVersion} />
        </div>
      </section>

      <section>
        <h2 className="section-title">Master password</h2>
        <div className="card">
          <ChangePasswordSetting onChanged={() => setFingerprintVersion((current) => current + 1)} />
        </div>
        <p className="mx-1 mt-2 text-[12px] leading-5 text-muted">
          Accounts stay encrypted on this device. A forgotten master password cannot be recovered. A backup uses its own password and does not replace the master password.
        </p>
      </section>

      {backup}

      <section>
        <h2 className="section-title">About</h2>
        <div className="card set-block text-[12.5px] leading-5 text-muted">
          <p>SecureKey Authenticator 1.0.0. Codes are generated on this device and are not sent to a server.</p>
          <p className="mt-1.5">Privacy: secrets stay in the encrypted vault. Backups are a separate encrypted file. The login assistant sends only an approved code to the open site.</p>
        </div>
      </section>
    </div>
  )
}

function SettingRow({ label, detail, children }: { label: string; detail?: string; children: ReactNode }) {
  return (
    <div className="set-row">
      <div className="min-w-0">
        <p className="text-[13px] font-medium">{label}</p>
        {detail ? <p className="mt-0.5 text-[12px] leading-4 text-muted">{detail}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function ChangePasswordSetting({ onChanged }: { onChanged: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const strength = checkPassword(next)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setError('')
    if (!current) {
      setError('Enter your current master password.')
      return
    }
    if (!strength.ok) {
      setError(strength.message ?? 'Choose a stronger master password.')
      return
    }
    if (next !== confirm) {
      setError('New passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const hadFingerprint = await fingerprintService.isEnabled()
      await vaultService.changePassword(current, next)
      setCurrent('')
      setNext('')
      setConfirm('')
      onChanged()
      setMessage(
        hadFingerprint
          ? 'Master password changed. Fingerprint unlock was turned off. Turn it on again if you use it.'
          : 'Master password changed.',
      )
    } catch (reason) {
      setError(knownError(reason, 'The master password could not be changed.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="set-block space-y-2.5" onSubmit={(event) => void submit(event)} autoComplete="off">
      <h3 className="text-[13px] font-medium">Change master password</h3>
      <input className={fieldClass} type="password" value={current} placeholder="Current master password" aria-label="Current master password" autoComplete="current-password" onChange={(event) => setCurrent(event.target.value)} />
      <input className={fieldClass} type="password" value={next} placeholder="New master password" aria-label="New master password" autoComplete="new-password" onChange={(event) => setNext(event.target.value)} />
      {next ? (
        <p className={strength.ok ? 'text-[11px] font-semibold text-good' : 'text-[11px] font-semibold text-warn'} aria-live="polite">
          Strength: {strength.label}
        </p>
      ) : null}
      <input className={fieldClass} type="password" value={confirm} placeholder="Confirm new master password" aria-label="Confirm new master password" autoComplete="new-password" onChange={(event) => setConfirm(event.target.value)} />
      <div className="flex justify-end pt-1">
        <button type="submit" disabled={busy} className="btn btn-glass">
          {busy ? 'Changing…' : 'Change master password'}
        </button>
      </div>
      {message ? <p role="status" className="note">{message}</p> : null}
      {error ? <p role="alert" className="text-[12.5px] leading-5 font-medium text-danger">{error}</p> : null}
    </form>
  )
}

function FingerprintSetting() {
  const [supported, setSupported] = useState<boolean | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    void fingerprintService.status().then((status) => {
      setSupported(status.supported)
      setEnabled(status.enabled)
    }).catch(() => setSupported(false))
  }, [])

  async function turnOn() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await fingerprintService.enable()
      setEnabled(true)
      setMessage('Fingerprint unlock is on for this device.')
    } catch (reason) {
      setError(reason instanceof FingerprintError ? reason.message : 'Fingerprint unlock could not be turned on.')
    } finally {
      setBusy(false)
    }
  }

  async function turnOff() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await fingerprintService.disable()
      setEnabled(false)
      setMessage('Fingerprint unlock is off. The master password still opens the vault.')
    } catch {
      setError('Fingerprint unlock could not be turned off.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="set-block">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[13px] font-medium">Fingerprint unlock</h3>
          <p className="mt-0.5 text-[12px] leading-4 text-muted">
            {supported === null
              ? 'Checking this device…'
              : supported
                ? enabled
                  ? 'The fingerprint sensor can open the vault. The master password still works.'
                  : 'Optional. Uses the fingerprint you added in Windows Hello. There is still no password reset.'
                : 'This device does not offer fingerprint or Windows Hello. The master password still opens the vault.'}
          </p>
        </div>
        {supported ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void (enabled ? turnOff() : turnOn())}
            className="btn btn-sm btn-glass"
          >
            {busy ? 'Waiting for your fingerprint…' : enabled ? 'Turn off fingerprint unlock' : 'Turn on fingerprint unlock'}
          </button>
        ) : null}
      </div>
      {message ? <p role="status" className="note mt-2.5">{message}</p> : null}
      {error ? <p role="alert" className="mt-2 text-[12.5px] leading-5 font-medium text-danger">{error}</p> : null}
    </div>
  )
}

const fieldClass = 'field h-9'
const selectClass = 'field h-8 w-auto min-w-[9.5rem] rounded-[9px] text-[13px]'

function downloadBackup(file: { createdAt: number }) {
  const blob = new Blob([JSON.stringify(file)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `securekey-backup-${file.createdAt}.json`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function knownError(reason: unknown, fallback: string): string {
  if (reason instanceof BackupError || reason instanceof VaultError || reason instanceof VaultWriteError) return reason.message
  return fallback
}
