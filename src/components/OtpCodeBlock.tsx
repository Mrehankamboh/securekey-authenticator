import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { PeriodBar } from '@/components/CountdownRing'
import { OTPDisplay } from '@/components/OTPDisplay'
import { useLiveTotp } from '@/hooks/useLiveTotp'
import { scheduleClipboardClear } from '@/services/clipboard.client'
import { clipboardClearDelay, shouldGroupCodes } from '@/services/settings.service'
import type { AccountRecord } from '@/types/account'

export function OtpCodeBlock({
  account,
  large = false,
  grouped = shouldGroupCodes(),
  hero = false,
  copy = true,
  compact = false,
  bar = false,
  size,
  copyStyle = 'label',
  extra,
}: {
  account: AccountRecord
  large?: boolean
  grouped?: boolean
  hero?: boolean
  copy?: boolean
  compact?: boolean
  bar?: boolean
  size?: 'row' | 'widget' | 'detail'
  /** A labelled capsule, or a round icon button for tight rows. */
  copyStyle?: 'label' | 'icon'
  /** Shown between the code and the copy button, such as the countdown ring. */
  extra?: ReactNode
}) {
  const { code, error } = useLiveTotp(account)
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)

  async function copyCode() {
    if (!code) return
    try {
      await writeClipboard(code)
      scheduleClipboardClear(clipboardClearDelay())
      setCopyError(false)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
      setCopyError(true)
    }
  }

  const iconOnly = copyStyle === 'icon'
  const copyLabel = copied ? 'Copied' : copyError ? 'Failed' : 'Copy'

  return (
    <div className={copy || bar || extra ? 'flex items-center justify-between gap-2.5' : 'min-w-0'}>
      <div className="min-w-0 flex-1">
        <OTPDisplay digits={account.digits} code={code} error={error} large={large} grouped={grouped} hero={hero} compact={compact} size={size} />
        {bar ? <PeriodBar period={account.period} /> : null}
      </div>
      {extra}
      {copy ? (
        <button
          type="button"
          onClick={() => {
            void copyCode()
          }}
          disabled={!code}
          aria-label={iconOnly ? 'Copy' : undefined}
          title={copyError ? 'Could not copy the code' : `Copy the ${account.issuer} code`}
          className={['copy-btn', iconOnly ? 'is-icon' : '', copied ? 'is-done' : '', copyError ? 'text-danger' : ''].filter(Boolean).join(' ')}
        >
          {copied ? <Check size={14} strokeWidth={2.4} aria-hidden="true" /> : <Copy size={iconOnly ? 14 : 13} aria-hidden="true" />}
          {iconOnly ? null : copyLabel}
        </button>
      ) : null}
      <p className="sr-only" role="status">
        {copied ? 'Code copied.' : copyError ? 'Could not copy the code.' : ''}
      </p>
    </div>
  )
}

async function writeClipboard(value: string) {
  const field = document.createElement('textarea')
  field.value = value
  field.setAttribute('readonly', '')
  field.style.position = 'fixed'
  field.style.left = '-9999px'
  document.body.append(field)
  field.focus()
  field.select()
  field.setSelectionRange(0, value.length)
  const copied = document.execCommand('copy')
  field.remove()
  if (copied) return
  if (!navigator.clipboard?.writeText) throw new Error('Could not copy the code.')
  await navigator.clipboard.writeText(value)
}
