import type { AccountRecord } from '@/types/account'

export interface HostRule {
  host: string
  includeSubdomains: boolean
}

const HOSTNAME =
  /^(?:localhost|(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63})$/

export function normalizeHostname(value: string): string | null {
  const trimmed = value.trim().toLowerCase()
  if (!trimmed || /[\s*]/.test(trimmed)) return null

  let host = trimmed
  if (host.includes('://')) {
    try {
      host = new URL(host).hostname
    } catch {
      return null
    }
  } else {
    host = host.split('/')[0]?.split('?')[0]?.split('#')[0]?.split(':')[0] ?? ''
  }

  host = host.replace(/\.$/, '')
  if (!HOSTNAME.test(host)) return null
  return host
}

export function hostMatches(hostname: string, rule: HostRule): boolean {
  const host = normalizeHostname(hostname)
  const expected = normalizeHostname(rule.host)
  if (!host || !expected) return false
  if (host === expected) return true
  if (!rule.includeSubdomains) return false
  return host.endsWith(`.${expected}`)
}

export function rulesForAccount(account: Pick<AccountRecord, 'issuer' | 'domains' | 'includeSubdomains'>): HostRule[] {
  const hosts = new Map<string, boolean>()
  for (const domain of account.domains ?? []) {
    const host = normalizeHostname(domain)
    if (host) hosts.set(host, account.includeSubdomains === true)
  }
  const issuerHost = normalizeHostname(account.issuer)
  if (issuerHost && !hosts.has(issuerHost)) hosts.set(issuerHost, false)
  return [...hosts].map(([host, includeSubdomains]) => ({ host, includeSubdomains }))
}

export function matchingAccounts<T extends Pick<AccountRecord, 'issuer' | 'domains' | 'includeSubdomains'>>(
  accounts: T[],
  hostname: string,
): T[] {
  return accounts.filter((account) => rulesForAccount(account).some((rule) => hostMatches(hostname, rule)))
}
