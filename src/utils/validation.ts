import { normalizeHostname } from '@/services/site-match'
import type { TotpAlgorithm, TotpDigits, TotpPeriod } from '@/types/account'

export interface AccountFormValues {
  accountName: string
  issuer: string
  username: string
  secret: string
  algorithm: TotpAlgorithm
  digits: TotpDigits
  period: TotpPeriod
  website: string
  includeSubdomains: boolean
  category: string
  favorite: boolean
}

export interface AccountFieldErrors {
  accountName?: string
  issuer?: string
  username?: string
  secret?: string
  digits?: string
  period?: string
  website?: string
  category?: string
}

const BASE32 = /^[A-Z2-7]+={0,6}$/

export function normalizeSecret(secret: string): string {
  return secret.replace(/[\s-]+/g, '').toUpperCase()
}

export function base32Bytes(secret: string): number {
  const stripped = secret.replace(/=+$/g, '')
  return Math.floor((stripped.length * 5) / 8)
}

export function validateSecret(secret: string, required: boolean): string | undefined {
  if (!secret) return required ? 'Enter the secret key.' : undefined
  const bytes = base32Bytes(secret)
  if (!BASE32.test(secret) || bytes < 10 || bytes > 64) {
    return 'Enter a complete Base32 secret key.'
  }
  return undefined
}

export function validateAccountForm(
  values: AccountFormValues,
  options: { secretRequired: boolean },
): AccountFieldErrors {
  const errors: AccountFieldErrors = {}

  if (!values.accountName.trim()) errors.accountName = 'Enter an account name.'
  else if (values.accountName.trim().length > 200) errors.accountName = 'Use a name of 200 characters or less.'
  if (!values.issuer.trim()) errors.issuer = 'Enter the website or issuer.'
  else if (values.issuer.trim().length > 200) errors.issuer = 'Use an issuer of 200 characters or less.'
  if (values.username.trim().length > 200) errors.username = 'Use a username of 200 characters or less.'

  const secretProblem = validateSecret(normalizeSecret(values.secret), options.secretRequired)
  if (secretProblem) errors.secret = secretProblem

  if (values.digits !== 6 && values.digits !== 7 && values.digits !== 8) {
    errors.digits = 'Digits must be 6, 7, or 8.'
  }

  if (values.period !== 30 && values.period !== 60) {
    errors.period = 'Period must be 30 or 60 seconds.'
  }

  if (values.website.trim() && !normalizeHostname(values.website)) {
    errors.website = 'Enter a hostname such as github.com.'
  }
  if (values.category.trim().length > 32) errors.category = 'Use a group name of 32 characters or less.'

  return errors
}

export function hasFieldErrors(errors: AccountFieldErrors): boolean {
  return Object.values(errors).some(Boolean)
}
