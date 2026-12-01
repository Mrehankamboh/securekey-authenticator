import { createGuardrails, generateSync } from 'otplib'
import type { TotpAlgorithm, TotpDigits, TotpPeriod } from '@/types/account'
import { normalizeSecret, validateSecret } from '@/utils/validation'

export interface TotpInput {
  secret: string
  algorithm?: TotpAlgorithm
  digits?: TotpDigits
  period?: TotpPeriod
  /** Unix time in milliseconds. Defaults to the current time. */
  timestamp?: number
}

export class TotpError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TotpError'
  }
}

/**
 * 80-bit secrets are what authenticator QR codes commonly provision.
 * RFC 4226 recommends 128 bits. Shorter keys are still rejected.
 */
const authenticatorGuardrails = createGuardrails({
  MIN_SECRET_BYTES: 10,
})

const ALGORITHMS = {
  SHA1: 'sha1',
  SHA256: 'sha256',
  SHA512: 'sha512',
} as const

export const totpService = {
  /**
   * RFC 6238: TOTP = HOTP(K, floor((unixTime - T0) / period)) with T0 = 0.
   * The code is derived here and is not logged.
   */
  generate(input: TotpInput): string {
    const secret = normalizeSecret(input.secret)
    const secretProblem = validateSecret(secret, true)
    if (secretProblem) throw new TotpError(secretProblem)

    const digits = input.digits ?? 6
    const period = input.period ?? 30
    const algorithm = input.algorithm ?? 'SHA1'

    if (digits !== 6 && digits !== 7 && digits !== 8) {
      throw new TotpError('Digits must be 6, 7, or 8.')
    }
    if (period !== 30 && period !== 60) {
      throw new TotpError('Period must be 30 or 60 seconds.')
    }

    const timestamp = input.timestamp ?? Date.now()
    if (!Number.isFinite(timestamp) || timestamp < 0) {
      throw new TotpError('Code time is invalid.')
    }

    try {
      return generateSync({
        secret,
        strategy: 'totp',
        algorithm: ALGORITHMS[algorithm],
        digits,
        period,
        epoch: Math.floor(timestamp / 1000),
        t0: 0,
        guardrails: authenticatorGuardrails,
      })
    } catch (error) {
      if (error instanceof TotpError) throw error
      throw new TotpError('Enter a complete Base32 secret key.')
    }
  },
}
