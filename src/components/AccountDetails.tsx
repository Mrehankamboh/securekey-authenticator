import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import type { AccountRecord } from '@/types/account'
import { accountLabel } from '@/components/AccountCard'
import { categoryName } from '@/services/account-organize'
import { CountdownRing } from '@/components/CountdownRing'
import { IssuerBadge } from '@/components/IssuerBadge'
import { OtpCodeBlock } from '@/components/OtpCodeBlock'

interface AccountDetailsProps {
  account: AccountRecord
  onBack: () => void
  onEdit: () => void
  onRemove: () => void
  grouped?: boolean
}

export function AccountDetails({ account, onBack, onEdit, onRemove, grouped }: AccountDetailsProps) {
  const [confirming, setConfirming] = useState(false)

  return (
    <section className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition duration-200 hover:text-text"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        Accounts
      </button>

      <div className="rounded-2xl border border-line bg-card p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        <div className="flex items-start gap-3">
          <IssuerBadge issuer={account.issuer} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-base font-semibold tracking-tight">{account.issuer}</h2>
                <p className="truncate text-xs text-muted">{accountLabel(account)}</p>
                <p className="mt-1 text-[11px] text-muted">
                  {categoryName(account)}
                  {account.favorite ? ' · Favorite' : ''}
                </p>
              </div>
              <CountdownRing period={account.period} />
            </div>
          </div>
        </div>
        <div className="mt-4">
          <OtpCodeBlock account={account} large grouped={grouped} />
        </div>
      </div>

      {account.domains && account.domains.length > 0 ? (
        <p className="text-xs text-muted">
          Website match: {account.domains.join(', ')}
          {account.includeSubdomains ? ', including subdomains' : ''}
        </p>
      ) : null}

      <dl className="grid grid-cols-3 gap-2 text-center">
        <Detail label="Algorithm" value={account.algorithm} />
        <Detail label="Digits" value={String(account.digits)} />
        <Detail label="Period" value={`${account.period}s`} />
      </dl>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onEdit}
          className="flex-1 rounded-xl border border-line px-3 py-2 text-sm font-medium transition duration-200 hover:border-accent/40"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="flex-1 rounded-xl border border-danger/40 px-3 py-2 text-sm font-medium text-danger transition duration-200 hover:bg-danger/10"
        >
          Remove
        </button>
      </div>

      {confirming ? (
        <div className="rounded-2xl border border-line bg-panel p-3" role="alertdialog" aria-labelledby="remove-title">
          <p id="remove-title" className="text-sm font-medium">
            Remove this account?
          </p>
          <p className="mt-1 text-xs leading-5 text-muted">
            The account and its secret are deleted from this device.
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted hover:text-text"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onRemove}
              className="rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-ink"
            >
              Remove
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-panel px-2 py-2">
      <dt className="text-[10px] tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 text-sm font-medium">{value}</dd>
    </div>
  )
}
