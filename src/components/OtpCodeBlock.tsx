import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { OTPDisplay } from '@/components/OTPDisplay'
import { useLiveTotp } from '@/hooks/useLiveTotp'
import { clipboardClearDelay, shouldGroupCodes } from '@/services/settings.service'
import type { AccountRecord } from '@/types/account'

export function OtpCodeBlock({
  account,
  large = false,
  grouped = shouldGroupCodes(),
}: {
  account: AccountRecord
  large?: boolean
  grouped?: boolean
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

  return (
    <div className="flex items-end justify-between gap-3">
      <OTPDisplay digits={account.digits} code={code} error={error} large={large} grouped={grouped} />
      <button
        type="button"
        onClick={() => {
          void copyCode()
        }}
        disabled={!code}
        className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-ink/40 px-2.5 py-1.5 text-xs font-semibold text-muted transition duration-200 hover:border-accent/50 hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
      >
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        {copied ? 'Copied' : copyError ? 'Failed' : 'Copy'}
      </button>
      <p className="sr-only" role="status">
        {copied ? 'Code copied.' : copyError ? 'Could not copy the code.' : ''}
      </p>
    </div>
  )
}

let clearTimer = 0

function scheduleClipboardClear(seconds: number) {
  window.clearTimeout(clearTimer)
  if (seconds <= 0) return
  clearTimer = window.setTimeout(() => {
    void writeClipboard(' ').catch(() => undefined)
  }, seconds * 1000)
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
