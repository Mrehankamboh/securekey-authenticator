import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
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
      <section className="glass rounded-3xl p-4">
        <h2 className="text-sm font-semibold tracking-tight">Encrypted backup</h2>
        <form className="mt-3 space-y-2" onSubmit={(event) => void exportBackup(event)} autoComplete="off">
          <input className={fieldClass} type="password" value={masterForBackup} placeholder="Master password" aria-label="Master password" autoComplete="current-password" onChange={(event) => setMasterForBackup(event.target.value)} />
          <input className={fieldClass} type="password" value={backupPassword} placeholder="Backup password" aria-label="Backup password" autoComplete="new-password" onChange={(event) => setBackupPassword(event.target.value)} />
          <input className={fieldClass} type="password" value={backupConfirm} placeholder="Confirm backup password" aria-label="Confirm backup password" autoComplete="new-password" onChange={(event) => setBackupConfirm(event.target.value)} />
          <button type="submit" disabled={busy} className="rounded-xl bg-accent px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">
            Download encrypted backup
          </button>
        </form>
        <form className="mt-4 space-y-2" onSubmit={(event) => void restoreBackup(event)} autoComplete="off">
          <input
            className="block w-full text-xs text-muted"
            type="file"
            accept="application/json,.json"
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
          <button type="submit" disabled={busy} className="rounded-xl border border-line px-3 py-2 text-sm font-medium disabled:opacity-60">
            Restore backup
          </button>
        </form>
        {message ? <p role="status" className="mt-3 text-xs text-accent">{message}</p> : null}
        {error ? <p role="alert" className="mt-3 text-xs leading-5 text-danger">{error}</p> : null}
      </section>
  )

  if (section === 'backup') return backup

  return (
    <div className="space-y-4">
      <section className="glass rounded-3xl p-4">
        <h2 className="text-sm font-semibold tracking-tight">Appearance</h2>
        <label className="mt-3 block text-xs text-muted">
          Theme
          <select
            className="control mt-1.5 w-full py-2 text-sm"
            value={settings.theme}
            onChange={(event) => void update({ theme: event.target.value as ThemeChoice })}
          >
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </label>
        <label className="mt-3 block text-xs text-muted">
          Code style
          <select
            className="control mt-1.5 w-full py-2 text-sm"
            value={settings.codeStyle}
            onChange={(event) => void update({ codeStyle: event.target.value as CodeStyle })}
          >
            <option value="grouped">Grouped digits</option>
            <option value="plain">Plain digits</option>
          </select>
        </label>
      </section>

      <section className="glass rounded-3xl p-4">
        <h2 className="text-sm font-semibold tracking-tight">Security</h2>
        <label className="mt-3 block text-xs text-muted">
          Auto-lock
          <select
            className="control mt-1.5 w-full py-2 text-sm"
            value={settings.autoLockMinutes}
            onChange={(event) => void update({ autoLockMinutes: Number(event.target.value) as AutoLockMinutes })}
          >
            <option value={1}>1 minute</option>
            <option value={5}>5 minutes</option>
            <option value={15}>15 minutes</option>
            <option value={30}>30 minutes</option>
          </select>
        </label>
        <label className="mt-3 block text-xs text-muted">
          Clear copied codes
          <select
            className="control mt-1.5 w-full py-2 text-sm"
            value={settings.clipboardSeconds}
            onChange={(event) => void chooseClipboard(Number(event.target.value) as ClipboardSeconds)}
          >
            <option value={0}>Never</option>
            <option value={15}>After 15 seconds</option>
            <option value={30}>After 30 seconds</option>
            <option value={60}>After 60 seconds</option>
          </select>
        </label>
        {settings.clipboardSeconds > 0 ? (
          <p className="mt-1.5 text-[11px] leading-5 text-muted">Clearing empties the clipboard, even if you copied something else since.</p>
        ) : null}
        {clipboardBlocked && settings.clipboardSeconds > 0 ? (
          <div role="alert" className="mt-1.5 text-xs leading-5 text-danger">
            Chrome has not allowed SecureKey to clear the clipboard, so copied codes stay there.{' '}
            <button type="button" className="font-semibold underline underline-offset-2" onClick={() => void allowClipboard()}>
              Allow
            </button>
          </div>
        ) : null}
        <FingerprintSetting key={fingerprintVersion} />
        <ChangePasswordSetting onChanged={() => setFingerprintVersion((current) => current + 1)} />
        <p className="mt-3 text-xs leading-5 text-muted">
          Accounts stay encrypted on this device. Forgetting the master password cannot be recovered. A backup uses its own password and does not replace that master password.
        </p>
      </section>

      {backup}

      <section className="glass rounded-3xl p-4 text-xs leading-5 text-muted">
        <h2 className="text-sm font-semibold tracking-tight text-text">About</h2>
        <p className="mt-2">SecureKey Authenticator 1.0.0. Codes are generated on this device and are not sent to a server.</p>
        <p className="mt-2">Privacy: secrets stay in the encrypted vault. Backups are a separate encrypted file. The login assistant sends only an approved code to the open site.</p>
      </section>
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
    <form className="mt-4 space-y-2 border-t border-line pt-3" onSubmit={(event) => void submit(event)} autoComplete="off">
      <h3 className="text-xs font-semibold tracking-tight text-text">Change master password</h3>
      <input className={fieldClass} type="password" value={current} placeholder="Current master password" aria-label="Current master password" autoComplete="current-password" onChange={(event) => setCurrent(event.target.value)} />
      <input className={fieldClass} type="password" value={next} placeholder="New master password" aria-label="New master password" autoComplete="new-password" onChange={(event) => setNext(event.target.value)} />
      {next ? (
        <p className={strength.ok ? 'text-[11px] text-accent' : 'text-[11px] text-warn'} aria-live="polite">
          Strength: {strength.label}
        </p>
      ) : null}
      <input className={fieldClass} type="password" value={confirm} placeholder="Confirm new master password" aria-label="Confirm new master password" autoComplete="new-password" onChange={(event) => setConfirm(event.target.value)} />
      <button type="submit" disabled={busy} className="rounded-xl border border-line px-3 py-2 text-sm font-medium disabled:opacity-60">
        {busy ? 'Changing…' : 'Change master password'}
      </button>
      {message ? <p role="status" className="text-xs text-accent">{message}</p> : null}
      {error ? <p role="alert" className="text-xs leading-5 text-danger">{error}</p> : null}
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
    <div className="mt-4 border-t border-line pt-3">
      <h3 className="text-xs font-semibold tracking-tight text-text">Fingerprint unlock</h3>
      {supported === null ? (
        <p className="mt-2 text-xs text-muted">Checking this device…</p>
      ) : supported ? (
        <>
          <p className="mt-2 text-xs leading-5 text-muted">
            {enabled
              ? 'The fingerprint sensor on this device can open the vault. The master password still works.'
              : 'Optional. Windows will ask for the fingerprint you added in Windows Hello. The master password still works, and there is still no password reset.'}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void (enabled ? turnOff() : turnOn())}
            className="mt-2 rounded-xl border border-line px-3 py-2 text-sm font-medium disabled:opacity-60"
          >
            {busy ? 'Waiting for your fingerprint…' : enabled ? 'Turn off fingerprint unlock' : 'Turn on fingerprint unlock'}
          </button>
        </>
      ) : (
        <p className="mt-2 text-xs leading-5 text-muted">
          This device does not offer fingerprint or Windows Hello. The master password still opens the vault.
        </p>
      )}
      {message ? <p role="status" className="mt-2 text-xs text-accent">{message}</p> : null}
      {error ? <p role="alert" className="mt-2 text-xs leading-5 text-danger">{error}</p> : null}
    </div>
  )
}

const fieldClass = 'w-full rounded-2xl border border-line bg-ink/80 px-3 py-2.5 text-sm text-text outline-none focus:border-accent/60'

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
