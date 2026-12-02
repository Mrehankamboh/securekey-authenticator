import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { QrScanner } from '@/components/QrScanner'
import type { ParsedOtpAuth } from '@/services/qr.service'
import { VaultWriteError } from '@/services/storage.service'
import { VaultError } from '@/services/vault.service'
import type { AccountFieldErrors, AccountFormValues } from '@/utils/validation'
import { hasFieldErrors, validateAccountForm } from '@/utils/validation'

interface AddAccountModalProps {
  mode: 'add' | 'edit'
  surface: 'popup' | 'dashboard'
  initialValues?: Omit<AccountFormValues, 'secret'>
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

const fieldClass =
  'w-full rounded-2xl border border-line bg-ink/80 px-3 py-2.5 text-sm outline-none focus:border-accent/60'

export function AddAccountModal({ mode, surface, initialValues, categories = [], startMethod = 'manual', onClose, onSave }: AddAccountModalProps) {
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
    secret: '',
  }))
  const [errors, setErrors] = useState<AccountFieldErrors>({})
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
  }, [])

  function update<K extends keyof AccountFormValues>(key: K, value: AccountFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    setNotice('')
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
          : 'w-[28rem] max-h-[calc(100%-2rem)] max-w-[calc(100%-2rem)]'
      }
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close()
      }}
    >
      <form
        className={
          surface === 'popup'
            ? 'surface-bg flex h-full flex-col'
            : 'glass flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-3xl shadow-[0_24px_80px_rgba(0,0,0,0.45)]'
        }
        onSubmit={(event) => void onSubmit(event)}
        autoComplete="off"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 id={titleId} className="text-base font-semibold tracking-tight">
              {mode === 'add' ? 'Add account' : 'Edit account'}
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              The secret is encrypted with your master password before it is saved.
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-lg px-2 py-1 text-xs text-muted hover:text-text"
          >
            Close
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {mode === 'add' ? (
            <div className="grid grid-cols-2 rounded-2xl border border-line bg-ink/50 p-1" role="tablist" aria-label="Add method">
              <TabButton pressed={method === 'manual'} onClick={() => setMethod('manual')}>
                Manual
              </TabButton>
              <TabButton pressed={method === 'scan'} onClick={() => setMethod('scan')}>
                Scan QR
              </TabButton>
            </div>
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
              <label className="flex items-center gap-2 text-xs text-muted">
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
              <label className="flex items-center gap-2 text-xs text-muted">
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
            <p role="status" className="rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-xs leading-5">
              {notice}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-xl px-3 py-2 text-sm text-muted hover:text-text"
          >
            Cancel
          </button>
          {showScan ? null : (
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-accent px-3 py-2 text-sm font-semibold text-ink transition duration-200 hover:brightness-110 focus-visible:outline-white disabled:opacity-60"
            >
              {mode === 'add' ? 'Save account' : 'Save changes'}
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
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
      className={
        pressed
          ? 'rounded-xl bg-accent/16 px-3 py-2 text-sm font-semibold text-text'
          : 'rounded-xl px-3 py-2 text-sm font-medium text-muted transition duration-200 hover:text-text'
      }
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
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-muted">
        {label}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="mt-1 text-[11px] leading-4 text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-[11px] leading-4 text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
