import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { QrScanner } from '@/components/QrScanner'
import type { ParsedOtpAuth } from '@/services/qr.service'
import { VaultWriteError } from '@/services/storage.service'
import { VaultError } from '@/services/vault.service'
import type { AccountFieldErrors, AccountFormValues } from '@/utils/validation'
import { hasFieldErrors, validateAccountForm } from '@/utils/validation'
import { closeDialogWithMotion } from '@/utils/motion'

/** What is kept of a half-filled form when the vault locks. Never the secret key itself. */
export interface AccountFormDraft {
  values: Omit<AccountFormValues, 'secret'>
  /** A secret key had been typed or scanned, so it has to be entered again. */
  hadSecret: boolean
}

interface AddAccountModalProps {
  mode: 'add' | 'edit'
  surface: 'popup' | 'dashboard'
  initialValues?: Omit<AccountFormValues, 'secret'>
  /** Text to put back after the vault locked while this form was open. */
  draft?: AccountFormDraft
  /** Reports the text worth keeping after every change, or null when nothing was changed. */
  onDraft?: (draft: AccountFormDraft | null) => void
  categories?: string[]
  startMethod?: 'manual' | 'scan'
  onClose: () => void
  onSave: (values: AccountFormValues) => Promise<void>
}

const EMPTY_FORM: AccountFormValues = {
  accountName: '',
  issuer: '',
  username: '',
  secret: '',
  algorithm: 'SHA1',
  digits: 6,
  period: 30,
  website: '',
  includeSubdomains: false,
  category: '',
  favorite: false,
}

const fieldClass = 'field h-9'

export function AddAccountModal({ mode, surface, initialValues, categories = [], startMethod = 'manual', draft, onDraft, onClose, onSave }: AddAccountModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const accountNameId = useId()
  const issuerId = useId()
  const usernameId = useId()
  const secretId = useId()
  const algorithmId = useId()
  const digitsId = useId()
  const periodId = useId()
  const websiteId = useId()
  const categoryId = useId()
  const [method, setMethod] = useState<'manual' | 'scan'>(startMethod)
  const [values, setValues] = useState<AccountFormValues>(() => ({
    ...EMPTY_FORM,
    ...initialValues,
    ...draft?.values,
    secret: '',
  }))
  const [errors, setErrors] = useState<AccountFieldErrors>({})
  const [notice, setNotice] = useState('')
  const [restored, setRestored] = useState(() => (draft ? restoredNotice(mode, draft) : ''))
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
  }, [])

  useEffect(() => {
    onDraft?.(draftOf(values, { ...EMPTY_FORM, ...initialValues }, draft?.hadSecret === true))
    // Only a change of the form's own text matters here.
  }, [values])

  function update<K extends keyof AccountFormValues>(key: K, value: AccountFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    setNotice('')
    // The reminder to enter the secret key again stays until that is done.
    if (key === 'secret' || !draft?.hadSecret) setRestored('')
  }

  function applyScan(parsed: ParsedOtpAuth) {
    setValues({
      accountName: parsed.accountName,
      issuer: parsed.issuer,
      username: '',
      secret: parsed.secret,
      algorithm: parsed.algorithm,
      digits: parsed.digits,
      period: parsed.period,
      website: '',
      includeSubdomains: false,
      category: '',
      favorite: false,
    })
    setErrors({})
    setMethod('manual')
    setRestored('')
    setNotice('QR code read. Review the account, then save it.')
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors = validateAccountForm(values, { secretRequired: mode === 'add' })
    setErrors(nextErrors)
    if (hasFieldErrors(nextErrors)) return

    setBusy(true)
    try {
      await onSave(values)
    } catch (error) {
      setNotice(
        error instanceof VaultError || error instanceof VaultWriteError
          ? error.message
          : 'The account could not be saved.',
      )
      setBusy(false)
    }
  }

  const showScan = mode === 'add' && method === 'scan'

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={
        surface === 'popup'
          ? 'modal-popup'
          : 'w-[30rem] max-h-[calc(100%-2rem)] max-w-[calc(100%-2rem)]'
      }
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault()
        closeDialogWithMotion(dialogRef.current)
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) closeDialogWithMotion(dialogRef.current)
      }}
    >
      <form
        className={
          surface === 'popup'
            ? 'sheet-full flex h-full flex-col'
            : 'sheet rim flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden'
        }
        onSubmit={(event) => void onSubmit(event)}
        autoComplete="off"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-4 pb-3">
          <div>
            <h2 id={titleId} className="text-[17px] font-semibold tracking-tight">
              {mode === 'add' ? 'Add account' : 'Edit account'}
            </h2>
            <p className="mt-0.5 text-[12.5px] leading-5 text-muted">
              The secret is encrypted with your master password before it is saved.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            title="Close"
            onClick={() => closeDialogWithMotion(dialogRef.current)}
            className="icon-btn icon-btn-sm"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="scroll-pane min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 pt-1 pb-4">
          {mode === 'add' ? (
            <div className="seg" role="tablist" aria-label="Add method">
              <TabButton pressed={method === 'manual'} onClick={() => setMethod('manual')}>
                Manual
              </TabButton>
              <TabButton pressed={method === 'scan'} onClick={() => setMethod('scan')}>
                Scan QR
              </TabButton>
            </div>
          ) : null}

          {restored ? (
            <p role="status" className="note">
              {restored}
            </p>
          ) : null}

          {showScan ? <QrScanner onScanned={applyScan} /> : null}

          {showScan ? null : (
            <>
              <Field label="Account name" id={accountNameId} error={errors.accountName}>
                <input
                  id={accountNameId}
                  className={fieldClass}
                  value={values.accountName}
                  maxLength={64}
                  aria-invalid={Boolean(errors.accountName)}
                  aria-describedby={errors.accountName ? `${accountNameId}-error` : undefined}
                  onChange={(event) => update('accountName', event.target.value)}
                />
              </Field>
              <Field label="Issuer / website" id={issuerId} error={errors.issuer}>
                <input
                  id={issuerId}
                  className={fieldClass}
                  value={values.issuer}
                  maxLength={64}
                  aria-invalid={Boolean(errors.issuer)}
                  aria-describedby={errors.issuer ? `${issuerId}-error` : undefined}
                  onChange={(event) => update('issuer', event.target.value)}
                />
              </Field>
              <Field
                label="Website hostname"
                id={websiteId}
                error={errors.website}
                hint="Optional. Exact site, such as github.com. The login assistant does not guess other sites."
              >
                <input
                  id={websiteId}
                  className={fieldClass}
                  value={values.website}
                  maxLength={253}
                  spellCheck={false}
                  autoCapitalize="off"
                  placeholder="github.com"
                  aria-invalid={Boolean(errors.website)}
                  aria-describedby={errors.website ? `${websiteId}-error` : `${websiteId}-hint`}
                  onChange={(event) => update('website', event.target.value)}
                />
              </Field>
              <label className="-mt-1.5 flex items-center gap-2 text-[12.5px] text-muted">
                <input
                  type="checkbox"
                  checked={values.includeSubdomains}
                  onChange={(event) => update('includeSubdomains', event.target.checked)}
                />
                Also match subdomains of that hostname
              </label>
              <Field label="Group" id={categoryId} error={errors.category} hint="Optional category, such as Work.">
                <input
                  id={categoryId}
                  className={fieldClass}
                  value={values.category}
                  maxLength={32}
                  list="securekey-groups"
                  aria-invalid={Boolean(errors.category)}
                  aria-describedby={errors.category ? `${categoryId}-error` : `${categoryId}-hint`}
                  onChange={(event) => update('category', event.target.value)}
                />
                <datalist id="securekey-groups">
                  {categories.map((category) => (
                    <option key={category} value={category} />
                  ))}
                </datalist>
              </Field>
              <label className="-mt-1.5 flex items-center gap-2 text-[12.5px] text-muted">
                <input
                  type="checkbox"
                  checked={values.favorite}
                  onChange={(event) => update('favorite', event.target.checked)}
                />
                Favorite
              </label>
              <Field label="Email or username" id={usernameId} hint="Optional">
                <input
                  id={usernameId}
                  className={fieldClass}
                  value={values.username}
                  maxLength={128}
                  autoComplete="off"
                  onChange={(event) => update('username', event.target.value)}
                />
              </Field>
              <Field
                label="Secret key"
                id={secretId}
                error={errors.secret}
                hint={mode === 'edit' ? 'Leave blank to keep the current secret.' : undefined}
              >
                <input
                  id={secretId}
                  className={`${fieldClass} font-mono tracking-wide`}
                  value={values.secret}
                  maxLength={128}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="characters"
                  placeholder="Base32 secret"
                  aria-invalid={Boolean(errors.secret)}
                  aria-describedby={errors.secret ? `${secretId}-error` : mode === 'edit' ? `${secretId}-hint` : undefined}
                  onChange={(event) => update('secret', event.target.value)}
                />
              </Field>
              <div className="grid grid-cols-3 gap-2">
                <Field label="Algorithm" id={algorithmId}>
                  <select
                    id={algorithmId}
                    className={fieldClass}
                    value={values.algorithm}
                    onChange={(event) => update('algorithm', event.target.value as AccountFormValues['algorithm'])}
                  >
                    <option value="SHA1">SHA1</option>
                    <option value="SHA256">SHA256</option>
                    <option value="SHA512">SHA512</option>
                  </select>
                </Field>
                <Field label="Digits" id={digitsId} error={errors.digits}>
                  <select
                    id={digitsId}
                    className={fieldClass}
                    value={values.digits}
                    aria-invalid={Boolean(errors.digits)}
                    aria-describedby={errors.digits ? `${digitsId}-error` : undefined}
                    onChange={(event) => update('digits', Number(event.target.value) as AccountFormValues['digits'])}
                  >
                    <option value={6}>6</option>
                    {values.digits === 7 ? <option value={7}>7</option> : null}
                    <option value={8}>8</option>
                  </select>
                </Field>
                <Field label="Period" id={periodId} error={errors.period}>
                  <select
                    id={periodId}
                    className={fieldClass}
                    value={values.period}
                    aria-invalid={Boolean(errors.period)}
                    aria-describedby={errors.period ? `${periodId}-error` : undefined}
                    onChange={(event) => update('period', Number(event.target.value) as AccountFormValues['period'])}
                  >
                    <option value={30}>30s</option>
                    <option value={60}>60s</option>
                  </select>
                </Field>
              </div>
            </>
          )}

          {notice ? (
            <p role="status" className="note">
              {notice}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-[var(--hairline)] px-5 py-3">
          <button
            type="button"
            onClick={() => closeDialogWithMotion(dialogRef.current)}
            className="btn btn-glass"
          >
            Cancel
          </button>
          {showScan ? null : (
            <button
              type="submit"
              disabled={busy}
              className="btn btn-accent"
            >
              {mode === 'add' ? 'Save account' : 'Save changes'}
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}

function draftOf(values: AccountFormValues, start: AccountFormValues, hadSecret: boolean): AccountFormDraft | null {
  const { secret, ...rest } = values
  const keys = Object.keys(rest) as (keyof typeof rest)[]
  if (!secret && !hadSecret && keys.every((key) => rest[key] === start[key])) return null
  return { values: rest, hadSecret: hadSecret || secret !== '' }
}

function restoredNotice(mode: 'add' | 'edit', draft: AccountFormDraft) {
  const back = 'SecureKey locked while this form was open. Your text is back.'
  if (!draft.hadSecret) return back
  return mode === 'add'
    ? `${back} Enter the secret key again.`
    : `${back} If you were changing the secret key, enter it again.`
}

function TabButton({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={pressed}
      onClick={onClick}
      className="seg-item"
    >
      {children}
    </button>
  )
}

function Field({
  label,
  id,
  error,
  hint,
  children,
}: {
  label: string
  id: string
  error?: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="mt-1.5 text-[11.5px] leading-4 text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-[11.5px] leading-4 font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
