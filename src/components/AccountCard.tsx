import { memo } from 'react'
import { ChevronDown, ChevronUp, Pencil, Star } from 'lucide-react'
import type { AccountRecord } from '@/types/account'
import { CountdownRing } from '@/components/CountdownRing'
import { IssuerBadge } from '@/components/IssuerBadge'
import { OtpCodeBlock } from '@/components/OtpCodeBlock'

interface AccountCardProps {
  account: AccountRecord
  onOpen: (accountId: string) => void
  onEdit?: (accountId: string) => void
  onToggleFavorite?: (accountId: string) => void
  onMove?: (accountId: string, direction: -1 | 1) => void
  selected?: boolean
  onSelect?: (accountId: string) => void
  grouped?: boolean
  layout?: 'popup' | 'dashboard'
  editing?: boolean
}

function AccountCardView({
  account,
  onOpen,
  onEdit,
  onToggleFavorite,
  onMove,
  selected,
  onSelect,
  grouped,
  layout = 'popup',
  editing = false,
}: AccountCardProps) {
  const label = accountLabel(account)

  if (layout === 'dashboard') {
    return (
      <article className="widget sheen" data-flip={account.id}>
        <div className="flex items-center gap-2.5">
          {onSelect ? (
            <input
              type="checkbox"
              checked={selected === true}
              aria-label={`Select ${account.issuer}`}
              onChange={() => onSelect(account.id)}
            />
          ) : null}
          <button type="button" onClick={() => onOpen(account.id)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] text-left">
            <IssuerBadge issuer={account.issuer} domains={account.domains} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold" title={account.issuer}>{account.issuer}</span>
              <span className="block truncate text-xs text-muted" title={label}>{label}</span>
            </span>
          </button>
          {onToggleFavorite ? (
            <button
              type="button"
              aria-pressed={account.favorite === true}
              aria-label={account.favorite ? 'Remove favorite' : 'Favorite account'}
              title={account.favorite ? 'Remove from favorites' : 'Add to favorites'}
              onClick={() => onToggleFavorite(account.id)}
              className={account.favorite ? 'icon-btn icon-btn-sm icon-btn-bare is-star text-star' : 'icon-btn icon-btn-sm icon-btn-bare is-star'}
            >
              <Star size={15} fill={account.favorite ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          ) : null}
          <CountdownRing period={account.period} orb small />
        </div>
        <div className="mt-3.5">
          <OtpCodeBlock account={account} grouped={grouped} hero size="widget" />
        </div>
      </article>
    )
  }

  return (
    <article className="group-row" data-flip={account.id}>
      {onSelect ? (
        <input
          type="checkbox"
          className="motion-pop"
          checked={selected === true}
          aria-label={`Select ${account.issuer}`}
          onChange={() => onSelect(account.id)}
        />
      ) : null}
      <button type="button" onClick={() => onOpen(account.id)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] text-left">
        <IssuerBadge issuer={account.issuer} domains={account.domains} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold" title={account.issuer}>{account.issuer}</span>
          <span className="block truncate text-xs text-muted" title={label}>{label}</span>
        </span>
      </button>
      {editing ? (
        <div className="motion-pop flex shrink-0 items-center gap-1">
          {onEdit ? (
            <button type="button" aria-label={`Edit ${account.issuer}`} title="Edit" onClick={() => onEdit(account.id)} className="icon-btn icon-btn-sm">
              <Pencil size={13} aria-hidden="true" />
            </button>
          ) : null}
          {onMove ? (
            <>
              <button type="button" aria-label="Move account up" title="Move up" onClick={() => onMove(account.id, -1)} className="icon-btn icon-btn-sm">
                <ChevronUp size={14} aria-hidden="true" />
              </button>
              <button type="button" aria-label="Move account down" title="Move down" onClick={() => onMove(account.id, 1)} className="icon-btn icon-btn-sm">
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>
      ) : (
        <div className="shrink-0">
          <OtpCodeBlock
            account={account}
            grouped={grouped}
            hero
            size="row"
            copyStyle="icon"
            extra={<CountdownRing period={account.period} orb small />}
          />
        </div>
      )}
    </article>
  )
}

export const AccountCard = memo(AccountCardView)

export function accountLabel(account: { accountName: string; username: string }) {
  if (account.username && account.username !== account.accountName) {
    return account.username
  }
  return account.accountName
}
