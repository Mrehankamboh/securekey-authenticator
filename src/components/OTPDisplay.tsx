import { shouldGroupCodes } from '@/services/settings.service'
import type { TotpDigits } from '@/types/account'

export function formatOtp(code: string): string {
  if (code.length === 8) return `${code.slice(0, 4)} ${code.slice(4)}`
  if (code.length === 7 || code.length === 6) return `${code.slice(0, 3)} ${code.slice(3)}`
  return code
}

export function OTPDisplay({
  digits,
  code,
  error,
  large = false,
  grouped = shouldGroupCodes(),
}: {
  digits: TotpDigits
  code?: string
  error?: string
  large?: boolean
  grouped?: boolean
}) {
  if (error) {
    return (
      <p className="text-sm font-medium text-danger" role="status">
        Invalid secret
      </p>
    )
  }

  if (!code) {
    const mask = digits === 8 ? '•••• ••••' : digits === 7 ? '••• ••••' : '••• •••'
    return (
      <p className="font-mono text-[1.45rem] leading-none tracking-[0.16em] text-text/40" aria-label="Code loading">
        {mask}
      </p>
    )
  }

  return (
    <p
      className={
        large
          ? 'font-mono text-[2rem] leading-none tracking-[0.14em] text-text'
          : 'font-mono text-[1.65rem] leading-none tracking-[0.14em] text-text'
      }
      aria-label="Current verification code"
    >
      {grouped ? formatOtp(code) : code}
    </p>
  )
}
