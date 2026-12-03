import { ArrowDownToLine, Camera, ImagePlus, Keyboard, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { LockScreen } from '@/components/LockScreen'
import { QrScanner } from '@/components/QrScanner'
import { createAuthenticatorImportSession } from '@/services/authenticator-import-session'
import type { AuthenticatorImportSession } from '@/services/authenticator-import-session'
import type { MigrationAccount } from '@/services/google-migration'
import {
  buildImportResult,
  defaultSelectedIds,
  formatMissingQr,
  formatQrProgress,
  isMigrationCode,
  prepareMigrationPreview,
  prepareOtpPreview,
  refreshSelectableRows,
  selectAllValid,
  sessionStatusLabel,
  skipDuplicateSelection,
  takeSelectedDrafts,
  toggleRow,
  wipeDraftSecrets,
} from '@/services/import-preview'
import type { ImportDraft, ImportPreviewRow, ImportResult, ImportRowStatus } from '@/services/import-preview'
import { QrParseError, qrService } from '@/services/qr.service'

type Stage = 'choose' | 'google' | 'totp' | 'upload' | 'preview' | 'confirm' | 'unlock' | 'result'
type ScanMethod = 'google' | 'totp' | 'upload'

const GOOGLE_STEPS = [
  'Open Google Authenticator.',
  'Open Transfer accounts.',
  'Select Export accounts.',
  'Select the accounts to transfer.',
  'Generate the export QR codes.',
  'Scan all required QR codes using SecureKey.',
]

const SECURITY_NOTES = [
  'Codes are read on this device only.',
  'Secret keys are not shown.',
  'Selected accounts are encrypted on this device only after you confirm.',
  'Accounts already on your phone are left in place.',
]

export function ImportAccounts({
  existing,
  locked,
  unlockMode,
  unlockBusy,
  unlockError,
  migrationCount,
  fingerprint,
  onUnlock,
  onFingerprint,
  onManual,
  onImport,
  onDashboard,
  onViewImported,
}: {
  existing: Array<{ issuer: string; secret: string }>
  locked: boolean
  unlockMode: 'setup' | 'unlock'
  unlockBusy: boolean
  unlockError: string
  migrationCount: number
  fingerprint: boolean
  onUnlock: (password: string) => Promise<boolean>
  onFingerprint: () => Promise<boolean>
  onManual: () => void
  onImport: (drafts: ImportDraft[]) => Promise<{ imported: number; failed: number; skippedDuplicates: number; needsUnlock: boolean }>
  onDashboard: () => void
  onViewImported: () => void
}) {
  const sessionRef = useRef(createAuthenticatorImportSession())
  const existingRef = useRef(existing)
  const draftsRef = useRef<ImportDraft[]>([])
  const confirmedRef = useRef(false)
  const saveOnceRef = useRef(false)
  const [stage, setStage] = useState<Stage>('choose')
  const [progress, setProgress] = useState(() => sessionRef.current.snapshot())
  const [rows, setRows] = useState<ImportPreviewRow[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [result, setResult] = useState<ImportResult | null>(null)
  const [notice, setNotice] = useState('')
  const [cameraOn, setCameraOn] = useState(false)
  const [scannerKey, setScannerKey] = useState(0)
  const [saving, setSaving] = useState(false)

  existingRef.current = existing
  const existingKey = existing.map((item) => `${item.issuer}\n${item.secret}`).join('\u0000')

  useEffect(() => {
    if (stage !== 'preview' && stage !== 'confirm') return
    const drafts = draftsRef.current
    if (drafts.length === 0) return
    const next = refreshSelectableRows(rows, drafts, existingRef.current)
    const changed = next.some((row, index) => row.status !== rows[index]?.status || row.selectable !== rows[index]?.selectable)
    if (!changed) return
    setRows(next)
    setSelected((current) => current.filter((id) => next.some((row) => row.id === id && row.selectable)))
  }, [existingKey, rows, stage])

  function dropDrafts() {
    wipeDraftSecrets(draftsRef.current)
    draftsRef.current = []
  }

  useEffect(() => {
    const session = sessionRef.current
    return () => {
      wipeDraftSecrets(draftsRef.current)
      session.clear()
    }
  }, [])

  function resetSession() {
    const next = sessionRef.current.restart()
    setProgress(next)
    setNotice('')
    setCameraOn(false)
    setScannerKey((key) => key + 1)
  }

  function showPreview(rows: ImportPreviewRow[], drafts: ImportDraft[]) {
    dropDrafts()
    draftsRef.current = drafts
    setRows(rows)
    setSelected(defaultSelectedIds(rows))
    setResult(null)
    setNotice('')
    setStage('preview')
  }

  function openPreview(accounts: MigrationAccount[]) {
    const prepared = prepareMigrationPreview(accounts, existingRef.current)
    showPreview(prepared.rows, prepared.drafts)
    const cleared = sessionRef.current.clear()
    setProgress(cleared)
  }

  function openOtp(value: string) {
    try {
      const prepared = prepareOtpPreview(qrService.parseOtpAuthUri(value))
      showPreview(prepared.rows, prepared.drafts)
    } catch (error) {
      setNotice(error instanceof QrParseError ? error.message : 'This QR code could not be read.')
    }
  }

  function handleText(value: string) {
    const migration = isMigrationCode(value)
    if (stage === 'google' || (stage === 'upload' && migration)) {
      if (!migration) {
        setNotice('This QR code is not a Google Authenticator export.')
        return
      }
      const next = sessionRef.current.add(value)
      setProgress(next)
      setNotice(next.error)
      if (next.status === 'complete') openPreview(next.accounts)
      else setStage('google')
      return
    }
    if (migration) {
      setNotice('This is a Google Authenticator export. Choose Google Authenticator so every QR code in the batch can be collected.')
      return
    }
    openOtp(value)
  }

  function choose(method: ScanMethod) {
    resetSession()
    dropDrafts()
    setRows([])
    setSelected([])
    setResult(null)
    setStage(method)
  }

  function cancel() {
    const next = sessionRef.current.cancel()
    setProgress(next)
    dropDrafts()
    setRows([])
    setSelected([])
    setResult(null)
    setNotice('')
    setCameraOn(false)
    setSaving(false)
    confirmedRef.current = false
    saveOnceRef.current = false
    setStage('choose')
  }

  function restart() {
    resetSession()
    dropDrafts()
    setRows([])
    setSelected([])
    setResult(null)
    setStage('google')
  }

  function askToSave() {
    if (saving) return
    if (locked) {
      setStage('unlock')
      return
    }
    confirmedRef.current = false
    setStage('confirm')
  }

  async function finishUnlock(ok: boolean) {
    if (!ok) return
    if (confirmedRef.current) await saveConfirmed(true)
    else setStage('confirm')
  }

  async function saveConfirmed(unlockedNow = false) {
    if (saving || saveOnceRef.current) return
    confirmedRef.current = true
    if (locked && !unlockedNow) {
      setStage('unlock')
      return
    }
    const chosen = takeSelectedDrafts(draftsRef.current, selected)
    saveOnceRef.current = true
    setSaving(true)
    setNotice('')
    try {
      const outcome = await onImport(chosen)
      if (outcome.needsUnlock) {
        saveOnceRef.current = false
        setStage('unlock')
        return
      }
      const next = buildImportResult(rows, selected, outcome)
      dropDrafts()
      wipeDraftSecrets(chosen)
      setResult(next)
      setRows([])
      setSelected([])
      sessionRef.current.clear()
      setStage('result')
    } catch (error) {
      saveOnceRef.current = false
      setNotice(error instanceof Error && error.name === 'VaultError' ? error.message : 'The selected accounts could not be saved.')
      setStage('preview')
    } finally {
      setSaving(false)
    }
  }

  const selectedCount = rows.filter((item) => item.selectable && selected.includes(item.id)).length

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">Import Accounts</h1>
        <p className="text-sm leading-6 text-muted">
          Bring existing authenticator accounts into SecureKey. Review every account before you continue.
        </p>
      </header>

      {stage === 'choose' ? (
        <>
          <SecurityCard />
          <section className="space-y-2" aria-label="Supported import methods">
            <h2 className="text-sm font-semibold">Supported import methods</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              <MethodButton
                icon={<ArrowDownToLine size={16} aria-hidden="true" />}
                title="Google Authenticator"
                body="Scan every export QR code from Transfer accounts."
                onClick={() => choose('google')}
              />
              <MethodButton
                icon={<Camera size={16} aria-hidden="true" />}
                title="Standard TOTP QR"
                body="Scan one time-based authenticator QR code."
                onClick={() => choose('totp')}
              />
              <MethodButton
                icon={<ImagePlus size={16} aria-hidden="true" />}
                title="Upload QR Image"
                body="Read a QR code from an image on this device."
                onClick={() => choose('upload')}
              />
              <MethodButton
                icon={<Keyboard size={16} aria-hidden="true" />}
                title="Manual Import"
                body="Enter one account with the add-account form."
                onClick={onManual}
              />
            </div>
            <p className="text-xs leading-5 text-muted">Other authenticator apps are not imported from this screen.</p>
          </section>
        </>
      ) : null}

      {stage === 'google' ? (
        <section className="space-y-3">
          <GoogleGuide />
          <ProgressCard progress={progress} cameraOn={cameraOn} notice={notice} />
          <QrScanner
            key={scannerKey}
            continuous
            onText={handleText}
            onCamera={setCameraOn}
            linkPlaceholder="Paste an export code"
          />
          <ActionRow>
            <button type="button" onClick={restart} className="rounded-full border border-line px-4 py-2 text-sm font-medium">
              Restart scanning
            </button>
            <button type="button" onClick={cancel} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-muted">
              Cancel
            </button>
          </ActionRow>
        </section>
      ) : null}

      {stage === 'totp' ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Standard TOTP QR</h2>
          <p className="text-sm leading-6 text-muted">Scan or paste one time-based setup code. The account stays on this screen until you confirm it.</p>
          {notice ? <p role="alert" className="text-xs leading-5 text-danger">{notice}</p> : null}
          <QrScanner key={scannerKey} onText={handleText} onCamera={setCameraOn} />
          <p role="status" className="text-xs text-muted">{cameraOn ? 'Camera is scanning.' : 'Camera is off.'}</p>
          <ActionRow>
            <button type="button" onClick={cancel} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-muted">
              Cancel
            </button>
          </ActionRow>
        </section>
      ) : null}

      {stage === 'upload' ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Upload QR Image</h2>
          <p className="text-sm leading-6 text-muted">Choose an image. A Google Authenticator export continues until every QR code in that batch is received.</p>
          {notice ? <p role="alert" className="text-xs leading-5 text-danger">{notice}</p> : null}
          <QrScanner key={scannerKey} showCamera={false} showLink={false} onText={handleText} />
          <ActionRow>
            <button type="button" onClick={cancel} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-muted">
              Cancel
            </button>
          </ActionRow>
        </section>
      ) : null}

      {stage === 'preview' ? (
        <PreviewPanel
          rows={rows}
          selected={selected}
          selectedCount={selectedCount}
          onToggle={(id) => setSelected((current) => toggleRow(rows, current, id))}
          onSelectAll={() => setSelected(selectAllValid(rows))}
          onClear={() => setSelected([])}
          onSkip={() => setSelected((current) => skipDuplicateSelection(rows, current))}
          onConfirm={askToSave}
          onCancel={cancel}
          saving={saving}
          notice={notice}
        />
      ) : null}

      {stage === 'confirm' ? (
        <section className="space-y-3 rounded-2xl border border-line bg-[#10182a] p-4">
          <h2 className="text-sm font-semibold">Confirm import</h2>
          <p className="text-sm leading-6 text-muted">
            Save {selectedCount} selected {selectedCount === 1 ? 'account' : 'accounts'} in the encrypted vault? Accounts already in SecureKey stay in place. Nothing is written until you confirm.
          </p>
          <ActionRow>
            <button type="button" onClick={() => void saveConfirmed()} disabled={saving || selectedCount === 0} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {saving ? 'Saving…' : 'Save in vault'}
            </button>
            <button type="button" onClick={() => setStage('preview')} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-muted">
              Back
            </button>
          </ActionRow>
        </section>
      ) : null}

      {stage === 'unlock' ? (
        <section className="space-y-3">
          <p className="text-sm leading-6 text-muted">The vault is locked. Unlock it to save the selected accounts. The import continues after the vault opens.</p>
          <LockScreen
            mode={unlockMode}
            busy={unlockBusy}
            error={unlockError}
            migrationCount={migrationCount}
            fingerprint={fingerprint}
            onFingerprint={() => {
              void onFingerprint().then((ok) => finishUnlock(ok))
            }}
            onSubmit={(password) => {
              void onUnlock(password).then((ok) => finishUnlock(ok))
            }}
          />
          <button type="button" onClick={cancel} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-muted">
            Cancel import
          </button>
        </section>
      ) : null}

      {stage === 'result' && result ? (
        <ResultPanel result={result} onDashboard={onDashboard} onViewImported={onViewImported} onAgain={cancel} />
      ) : null}
    </div>
  )
}

function SecurityCard() {
  return (
    <section className="rounded-2xl border border-line bg-[#10182a] p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#123d32] text-[#34d399]">
          <ShieldCheck size={16} aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-sm font-semibold">Security</h2>
          <ul className="mt-2 space-y-1 text-sm leading-6 text-muted">
            {SECURITY_NOTES.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function GoogleGuide() {
  return (
    <section className="rounded-2xl border border-line bg-[#10182a] p-4">
      <h2 className="text-sm font-semibold">Export from Google Authenticator</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-6 text-muted">
        {GOOGLE_STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="mt-3 text-sm leading-6 text-text">The original accounts on your phone will not be deleted.</p>
    </section>
  )
}

function ProgressCard({
  progress,
  cameraOn,
  notice,
}: {
  progress: AuthenticatorImportSession
  cameraOn: boolean
  notice: string
}) {
  const missing = formatMissingQr(progress.missingIndexes)
  return (
    <section className="rounded-2xl border border-line bg-[#10182a] p-4" aria-live="polite">
      <h2 className="text-sm font-semibold">QR collection</h2>
      <p className="mt-2 text-sm">{formatQrProgress(progress.receivedCount, progress.expectedCount)}</p>
      <p className="mt-1 text-xs text-muted">Status: {sessionStatusLabel(progress.status)}</p>
      <p className="mt-1 text-xs text-muted">{cameraOn ? 'Camera is scanning.' : 'Camera is off.'}</p>
      {missing ? <p className="mt-1 text-xs text-warn">{missing}</p> : null}
      {progress.status === 'collecting' ? <p className="mt-2 text-xs leading-5 text-muted">Scan the remaining QR codes from the same export. Codes from a different export are rejected.</p> : null}
      {notice ? <p role="alert" className="mt-2 text-xs leading-5 text-danger">{notice}</p> : null}
    </section>
  )
}

function PreviewPanel({
  rows,
  selected,
  selectedCount,
  onToggle,
  onSelectAll,
  onClear,
  onSkip,
  onConfirm,
  onCancel,
  saving,
  notice,
}: {
  rows: ImportPreviewRow[]
  selected: string[]
  selectedCount: number
  onToggle: (id: string) => void
  onSelectAll: () => void
  onClear: () => void
  onSkip: () => void
  onConfirm: () => void
  onCancel: () => void
  saving: boolean
  notice: string
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Account preview</h2>
          <p className="mt-1 text-xs text-muted">{selectedCount} valid {selectedCount === 1 ? 'account' : 'accounts'} selected. Nothing is saved until you confirm.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onSelectAll} className="rounded-full border border-line px-3 py-1.5 text-xs font-medium">
            Select all valid
          </button>
          <button type="button" onClick={onClear} className="rounded-full border border-line px-3 py-1.5 text-xs font-medium">
            Deselect all
          </button>
          <button type="button" onClick={onSkip} className="rounded-full border border-line px-3 py-1.5 text-xs font-medium">
            Skip duplicates
          </button>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-line bg-[#10182a] px-4 py-6 text-sm text-muted">No accounts were found in this export.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((item) => (
            <li key={item.id}>
              <label className="flex items-start gap-3 rounded-2xl border border-line bg-[#10182a] px-3 py-3">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={selected.includes(item.id)}
                  disabled={!item.selectable}
                  onChange={() => onToggle(item.id)}
                  aria-label={`${item.issuer} ${item.accountName}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{item.issuer || 'No issuer'}</span>
                    <StatusBadge status={item.status} />
                  </span>
                  <span className="mt-0.5 block text-sm text-muted">{item.accountName}</span>
                  {item.username ? <span className="mt-0.5 block text-xs text-muted">{item.username}</span> : null}
                  <span className="mt-1 block text-xs leading-5 text-muted">{item.detail}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {notice ? <p role="alert" className="text-xs leading-5 text-danger">{notice}</p> : null}
      <ActionRow>
        <button
          type="button"
          onClick={onConfirm}
          disabled={selectedCount === 0 || saving}
          className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Import Selected Accounts'}
        </button>
        <button type="button" onClick={onCancel} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-muted">
          Cancel
        </button>
      </ActionRow>
    </section>
  )
}

function ResultPanel({
  result,
  onDashboard,
  onViewImported,
  onAgain,
}: {
  result: ImportResult
  onDashboard: () => void
  onViewImported: () => void
  onAgain: () => void
}) {
  const lines = [
    ['Total accounts detected', result.detected],
    ['Successfully imported', result.imported],
    ['Skipped duplicates', result.duplicates],
    ['Duplicate warnings', result.warnings],
    ['Unsupported accounts', result.unsupported],
    ['Invalid accounts', result.invalid],
    ['Failed saves', result.failed],
  ] as const
  return (
    <section className="space-y-3 rounded-2xl border border-line bg-[#10182a] p-4" role="status">
      <h2 className="text-sm font-semibold">Import review</h2>
      <dl className="grid gap-2 sm:grid-cols-2">
        {lines.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line px-3 py-2">
            <dt className="text-[11px] text-muted">{label}</dt>
            <dd className="text-lg font-semibold tracking-tight">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm leading-6 text-muted">
        {result.imported === 1 ? '1 account was saved on this device.' : result.imported > 1 ? `${result.imported} accounts were saved on this device.` : 'No accounts were saved.'}
      </p>
      {result.failed > 0 ? <p role="alert" className="text-sm leading-6 text-danger">{result.failed === 1 ? '1 selected account could not be saved.' : `${result.failed} selected accounts could not be saved.`}</p> : null}
      <ActionRow>
        <button type="button" onClick={onDashboard} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white">
          Back to Dashboard
        </button>
        <button type="button" onClick={onViewImported} className="rounded-full border border-line px-4 py-2 text-sm font-medium">
          View Imported Accounts
        </button>
        <button type="button" onClick={onAgain} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-muted">
          Start Another Import
        </button>
      </ActionRow>
    </section>
  )
}

function StatusBadge({ status }: { status: ImportRowStatus }) {
  const label =
    status === 'valid' ? 'Ready' : status === 'duplicate' ? 'Duplicate' : status === 'warning' ? 'Warning' : status === 'unsupported' ? 'Unsupported' : 'Invalid'
  const tone =
    status === 'valid'
      ? 'bg-[#123d32] text-[#34d399]'
      : status === 'invalid'
        ? 'bg-[#3a1d24] text-danger'
        : status === 'warning' || status === 'unsupported'
          ? 'bg-[#3a2d16] text-warn'
          : 'bg-white/5 text-muted'
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{label}</span>
}

function MethodButton({ icon, title, body, onClick }: { icon: ReactNode; title: string; body: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-2xl border border-line bg-[#10182a] p-3 text-left hover:border-accent/40">
      <span className="flex items-center gap-2 text-sm font-semibold">
        <span className="text-accent">{icon}</span>
        {title}
      </span>
      <span className="mt-1 block text-xs leading-5 text-muted">{body}</span>
    </button>
  )
}

function ActionRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>
}
