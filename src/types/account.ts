export type TotpAlgorithm = 'SHA1' | 'SHA256' | 'SHA512'

export type TotpDigits = 6 | 7 | 8

export type TotpPeriod = 30 | 60

/** Account metadata shown in the interface. The secret is not part of this model. */
export interface AccountProfile {
  id: string
  accountName: string
  issuer: string
  username: string
  algorithm: TotpAlgorithm
  digits: TotpDigits
  period: TotpPeriod
  /** Exact hostnames the login assistant may fill. Issuer is also used when it is a hostname. */
  domains?: string[]
  /** When set, a saved hostname also matches its subdomains. */
  includeSubdomains?: boolean
  /** Named group. Empty means General. */
  category?: string
  favorite?: boolean
  /** Manual order. Lower numbers appear first. */
  position?: number
  /** Unix time in milliseconds. */
  createdAt?: number
}

/**
 * Account plus its Base32 secret.
 * The secret is encrypted inside the vault and is only available after unlock.
 */
export interface AccountRecord extends AccountProfile {
  secret: string
}
