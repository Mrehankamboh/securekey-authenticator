import { memo } from 'react'
import { ChevronDown, ChevronUp, Star } from 'lucide-react'
import type { AccountRecord } from '@/types/account'
import { CountdownRing } from '@/components/CountdownRing'
import { IssuerBadge } from '@/components/IssuerBadge'
import { OtpCodeBlock } from '@/components/OtpCodeBlock'
import { categoryName, isRecent } from '@/services/account-organize'

interface AccountCardProps {
  account: AccountRecord
  onOpen: (accountId: string) => void
  onToggleFavorite?: (accountId: string) => void
  onMove?: (accountId: string, direction: -1 | 1) => void
  selected?: boolean
  onSelect?: (accountId: string) => void
  grouped?: boolean
}

function AccountCardView({ account, onOpen, onToggleFavorite, onMove, selected, onSelect, grouped }: AccountCardProps) {
  return (
    <article className="rounded-2xl border border-line bg-card shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition duration-200 hover:border-accent/40">
      <button
        type="button"
        onClick={() => onOpen(account.id)}
        className="flex w-full items-start gap-3 rounded-2xl px-3 pt-3 pb-1 text-left"
      >
        {onSelect ? (
          <input
            type="checkbox"
            checked={selected === true}
            aria-label={`Select ${account.issuer}`}
            onClick={(event) => event.stopPropagation()}
            onChange={() => onSelect(account.id)}
          />
        ) : null}
        <IssuerBadge issuer={account.issuer} />
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold tracking-tight">{account.issuer}</span>
              <span className="mt-0.5 block truncate text-xs text-muted">{accountLabel(account)}</span>
              <span className="mt-1 flex items-center gap-1.5 text-[10px] text-muted">
                <span>{categoryName(account)}</span>
                {isRecent(account) ? <span className="text-accent">New</span> : null}
              </span>
            </span>
            <CountdownRing period={account.period} />
          </span>
        </span>
      </button>
      <div className="flex items-center justify-between gap-2 px-3 pt-1.5 pb-3">
        <div className="min-w-0 flex-1">
          <OtpCodeBlock account={account} grouped={grouped} />
        </div>
        <div className="flex items-center gap-1">
          {onToggleFavorite ? (
            <button
              type="button"
              aria-pressed={account.favorite === true}
              aria-label={account.favorite ? 'Remove favorite' : 'Favorite account'}
              onClick={() => onToggleFavorite(account.id)}
              className="rounded-lg p-1.5 text-muted transition duration-200 hover:text-warn"
            >
              <Star size={14} fill={account.favorite ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          ) : null}
          {onMove ? (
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
      </div>
    </article>
  )
}

export const AccountCard = memo(AccountCardView)

export function accountLabel(account: { accountName: string; username: string }) {
  if (account.username && account.username !== account.accountName) {
    return `${account.accountName} · ${account.username}`
  }
  return account.accountName
}
