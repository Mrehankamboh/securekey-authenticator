import type { TotpAlgorithm, TotpDigits, TotpPeriod } from '@/types/account'
import { normalizeSecret, validateSecret } from '@/utils/validation'

export interface ParsedOtpAuth {
  accountName: string
  issuer: string
  secret: string
  algorithm: TotpAlgorithm
  digits: TotpDigits
  period: TotpPeriod
}

export class QrParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'QrParseError'
  }
}

export const qrService = {
  parseOtpAuthUri(uri: string): ParsedOtpAuth {
    const trimmed = uri.trim()
    let parsed: URL
    try {
      parsed = new URL(trimmed)
    } catch {
      throw new QrParseError('This is not an authenticator QR code.')
    }

    if (parsed.protocol !== 'otpauth:') {
      throw new QrParseError('This is not an authenticator QR code.')
    }
    if (parsed.hostname.toLowerCase() !== 'totp') {
      throw new QrParseError('Only time-based authenticator codes are supported.')
    }

    const secret = normalizeSecret(parsed.searchParams.get('secret') ?? '')
    const secretProblem = validateSecret(secret, true)
    if (secretProblem) throw new QrParseError(secretProblem)

    const label = decodeLabel(parsed.pathname)
    const splitAt = label.indexOf(':')
    const pathIssuer = splitAt >= 0 ? label.slice(0, splitAt).trim() : ''
    const accountName = (splitAt >= 0 ? label.slice(splitAt + 1) : label).trim()
    const queryIssuer = (parsed.searchParams.get('issuer') ?? '').trim()
    const issuer = queryIssuer || pathIssuer

    if (!accountName) throw new QrParseError('This QR code is missing an account name.')

    return {
      accountName,
      issuer,
      secret,
      algorithm: parseAlgorithm(parsed.searchParams.get('algorithm')),
      digits: parseDigits(parsed.searchParams.get('digits')),
      period: parsePeriod(parsed.searchParams.get('period')),
    }
  },
}

function decodeLabel(pathname: string): string {
  const raw = pathname.replace(/^\//, '')
  try {
    return decodeURIComponent(raw).trim()
  } catch {
    return raw.trim()
  }
}

function parseAlgorithm(value: string | null): TotpAlgorithm {
  if (!value) return 'SHA1'
  const algorithm = value.trim().toUpperCase()
  if (algorithm === 'SHA1' || algorithm === 'SHA256' || algorithm === 'SHA512') return algorithm
  throw new QrParseError('This QR code uses an unsupported algorithm.')
}

function parseDigits(value: string | null): TotpDigits {
  if (!value) return 6
  const digits = Number(value)
  if (digits === 6 || digits === 7 || digits === 8) return digits
  throw new QrParseError('This QR code uses an unsupported number of digits.')
}

function parsePeriod(value: string | null): TotpPeriod {
  if (!value) return 30
  const period = Number(value)
  if (period === 30 || period === 60) return period
  throw new QrParseError('This QR code uses an unsupported time interval.')
}
