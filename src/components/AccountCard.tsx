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
  if (layout === 'dashboard') {
    return (
      <article className="flex items-center gap-3 rounded-2xl border border-line bg-[#10182a] px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        {onSelect ? (
          <input
            type="checkbox"
            checked={selected === true}
            aria-label={`Select ${account.issuer}`}
            onChange={() => onSelect(account.id)}
          />
        ) : null}
        <button type="button" onClick={() => onOpen(account.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <IssuerBadge issuer={account.issuer} domains={account.domains} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{account.issuer}</span>
            <span className="block truncate text-[11px] text-muted">{accountLabel(account)}</span>
          </span>
          <CountdownRing period={account.period} orb small />
        </button>
        <span className="shrink-0">
          <OtpCodeBlock account={account} grouped={grouped} hero compact />
        </span>
        {onToggleFavorite ? (
          <button
            type="button"
            aria-pressed={account.favorite === true}
            aria-label={account.favorite ? 'Remove favorite' : 'Favorite account'}
            onClick={() => onToggleFavorite(account.id)}
            className={account.favorite ? 'text-[#f5c451]' : 'text-muted hover:text-[#f5c451]'}
          >
            <Star size={15} fill={account.favorite ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        ) : null}
      </article>
    )
  }

  return (
    <article className="rounded-[1.2rem] border border-white/10 bg-[#121a2f] px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_10px_24px_rgba(0,0,0,0.16)]">
      <button type="button" onClick={() => onOpen(account.id)} className="flex w-full items-center gap-2.5 text-left">
        {onSelect ? (
          <input
            type="checkbox"
            checked={selected === true}
            aria-label={`Select ${account.issuer}`}
            onClick={(event) => event.stopPropagation()}
            onChange={() => onSelect(account.id)}
          />
        ) : null}
        <IssuerBadge issuer={account.issuer} domains={account.domains} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{account.issuer}</span>
          <span className="block truncate text-[11px] text-muted">{accountLabel(account)}</span>
        </span>
        <CountdownRing period={account.period} orb />
      </button>
      <div className="mt-2 flex items-center gap-2 pl-[3.25rem]">
        <div className="min-w-0 flex-1">
          <OtpCodeBlock account={account} grouped={grouped} hero bar />
        </div>
        {editing && onEdit ? (
          <button type="button" aria-label={`Edit ${account.issuer}`} onClick={() => onEdit(account.id)} className="rounded-lg p-1 text-muted hover:text-text">
            <Pencil size={14} aria-hidden="true" />
          </button>
        ) : null}
        {editing && onMove ? (
          <>
            <button type="button" aria-label="Move account up" onClick={() => onMove(account.id, -1)} className="rounded-lg p-1 text-muted hover:text-text">
              <ChevronUp size={14} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Move account down" onClick={() => onMove(account.id, 1)} className="rounded-lg p-1 text-muted hover:text-text">
              <ChevronDown size={14} aria-hidden="true" />
            </button>
          </>
        ) : null}
      </div>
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
