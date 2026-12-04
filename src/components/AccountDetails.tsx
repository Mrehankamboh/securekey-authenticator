import { ChevronLeft, Pencil, Trash2 } from 'lucide-react'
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
  const label = accountLabel(account)
  const website = account.domains && account.domains.length > 0
    ? `${account.domains.join(', ')}${account.includeSubdomains ? ', and subdomains' : ''}`
    : ''

  return (
    <section className="mx-auto max-w-xl space-y-3">
      <button type="button" onClick={onBack} className="btn btn-sm btn-plain -ml-1 pl-1.5">
        <ChevronLeft size={15} aria-hidden="true" />
        Accounts
      </button>

      <div className="card sheen rim px-4 pt-4 pb-4">
        <div className="flex items-center gap-3">
          <IssuerBadge issuer={account.issuer} domains={account.domains} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[16px] font-semibold tracking-tight" title={account.issuer}>{account.issuer}</h2>
            <p className="truncate text-[12.5px] text-muted" title={label}>{label}</p>
          </div>
          <CountdownRing period={account.period} />
        </div>
        <div className="mt-5">
          <OtpCodeBlock account={account} grouped={grouped} hero size="detail" bar />
        </div>
      </div>

      <dl className="card">
        <Detail label="Group" value={categoryName(account) + (account.favorite ? ' · Favorite' : '')} />
        {website ? <Detail label="Website" value={website} /> : null}
        <Detail label="Algorithm" value={account.algorithm} />
        <Detail label="Digits" value={String(account.digits)} />
        <Detail label="Period" value={`${account.period} seconds`} />
      </dl>

      <div className="flex gap-2">
        <button type="button" onClick={onEdit} className="btn btn-glass flex-1">
          <Pencil size={13} aria-hidden="true" />
          Edit
        </button>
        <button type="button" onClick={() => setConfirming(true)} className="btn btn-danger flex-1">
          <Trash2 size={13} aria-hidden="true" />
          Remove
        </button>
      </div>

      {confirming ? (
        <div className="sheet rim p-4" role="alertdialog" aria-labelledby="remove-title">
          <p id="remove-title" className="text-[14px] font-semibold">
            Remove {account.issuer}?
          </p>
          <p className="mt-1 text-[12.5px] leading-5 text-muted">
            The account and its secret are deleted from this device. Sign-ins that need this code stop working here.
          </p>
          <div className="mt-3.5 flex justify-end gap-2">
            <button type="button" onClick={() => setConfirming(false)} className="btn btn-sm btn-glass">
              Cancel
            </button>
            <button type="button" onClick={onRemove} className="btn btn-sm btn-danger-fill">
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
    <div className="set-row min-h-10 py-2">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-right text-[13px] font-medium" title={value}>{value}</dd>
    </div>
  )
}
