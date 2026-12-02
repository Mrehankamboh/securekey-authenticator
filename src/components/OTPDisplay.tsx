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
  hero = false,
  compact = false,
}: {
  digits: TotpDigits
  code?: string
  error?: string
  large?: boolean
  grouped?: boolean
  hero?: boolean
  compact?: boolean
}) {
  if (error) {
    return (
      <p className="text-sm font-medium text-danger" role="status">
        Invalid secret
      </p>
    )
  }

  const shown = code ? (grouped ? formatOtp(code) : code) : maskFor(digits)
  if (hero) {
    return (
      <p
        className={large ? 'otp-hero otp-hero-lg' : compact ? 'otp-hero otp-hero-sm' : code ? 'otp-hero' : 'otp-hero is-empty'}
        aria-label={code ? 'Current verification code' : 'Code loading'}
      >
        {shown}
      </p>
    )
  }
  return (
    <p className="otp-row" aria-label={code ? 'Current verification code' : 'Code loading'}>
      {[...shown].map((char, index) =>
        char === ' ' ? (
          <span key={`${char}-${index}`} className="otp-gap" />
        ) : (
          <span key={`${char}-${index}`} className={large ? 'otp-digit otp-digit-lg' : code ? 'otp-digit' : 'otp-digit is-empty'}>
            {char}
          </span>
        ),
      )}
    </p>
  )
}

function maskFor(digits: TotpDigits) {
  if (digits === 8) return '•••• ••••'
  if (digits === 7) return '••• ••••'
  return '••• •••'
}
