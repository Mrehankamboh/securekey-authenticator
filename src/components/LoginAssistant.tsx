import { useEffect, useState } from 'react'
import { accountLabel } from '@/components/AccountCard'
import { useLiveTotp } from '@/hooks/useLiveTotp'
import { allowSiteAccess, fillApprovedAccount, formUpdate, readAssistantStatus } from '@/services/assistant.client'
import type { AssistantStatus } from '@/services/assistant.client'
import { matchingAccounts } from '@/services/site-match'
import type { AccountRecord } from '@/types/account'

interface LoginAssistantProps {
  surface: 'popup' | 'dashboard'
  accounts: AccountRecord[]
  quiet?: boolean
  enabled?: boolean
}

export function LoginAssistant({ surface, accounts, quiet = false, enabled = true }: LoginAssistantProps) {
  const [status, setStatus] = useState<AssistantStatus | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')

  useEffect(() => {
    if (surface !== 'popup') return
    let active = true
    void readAssistantStatus().then((next) => {
      if (active) setStatus(next)
    })
    if (!globalThis.chrome?.runtime?.onMessage) {
      return () => {
        active = false
      }
    }
    const onMessage = (message: unknown, sender: chrome.runtime.MessageSender) => {
      if (sender.id !== chrome.runtime.id) return
      if (!message || typeof message !== 'object' || !('type' in message) || message.type !== 'SECUREKEY_FORM') return
      const update = formUpdate(message)
      if (!update) return
      const frameHost = hostnameOf(sender.tab?.url)
      setStatus((current) => {
        if (!current || current.tabId == null || sender.tab?.id !== current.tabId || frameHost !== current.hostname) return current
        return { ...current, ...update, found: update.layout !== 'none' }
      })
    }
    chrome.runtime.onMessage.addListener(onMessage)
    return () => {
      active = false
      chrome.runtime.onMessage.removeListener(onMessage)
    }
  }, [surface])

  if (surface === 'dashboard') {
    return (
      <section className="glass rounded-3xl px-4 py-3.5">
        <h2 className="text-sm font-semibold tracking-tight">Login assistant</h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          Open the SecureKey popup on a verification page to fill a code. The form is not submitted for you.
        </p>
      </section>
    )
  }

  if (!enabled) {
    return quiet ? null : <p className="text-xs leading-5 text-muted">Login assistant is off. Turn Draft Ready back on from the dashboard.</p>
  }

  if (quiet && (!status || status.state === 'checking' || status.state === 'unsupported' || (status.state === 'ready' && !status.found))) {
    return null
  }

  if (!status || status.state === 'checking') {
    return <p className="text-xs text-muted">Checking this page…</p>
  }

  if (status.state === 'unsupported') {
    return <p className="rounded-2xl border border-line/80 bg-ink/35 px-3 py-2 text-xs leading-5 text-muted">{status.detail}</p>
  }

  const matches = status.found ? matchingAccounts(accounts, status.hostname) : []

  async function fill(account: AccountRecord) {
    if (status?.tabId == null) return
    setBusyId(account.id)
    setNotice('')
    setError('')
    try {
      const result = await fillApprovedAccount(status.tabId, account)
      if (result.ok) setNotice('Code filled. Review it, then sign in yourself.')
      else setError(result.reason)
    } catch {
      setError('The code could not be filled.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <section className="glass rounded-3xl px-3.5 py-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">This site</h2>
          <p className="mt-0.5 text-[11px] text-muted">{status.hostname || 'Current page'}</p>
        </div>
        <StatusPill found={status.state === 'ready' && status.found} blocked={status.state === 'page-blocked'} />
      </div>

      {status.state === 'page-blocked' ? (
        <p role="alert" className="mt-2 text-xs leading-5 text-danger">
          {status.detail || 'SecureKey cannot read this page.'}
        </p>
      ) : null}

      {status.state === 'ready' && !status.found ? (
        <p className="mt-2 text-xs leading-5 text-muted">No verification field on this page.</p>
      ) : null}

      {status.state === 'ready' && status.found && matches.length === 0 ? (
        <p className="mt-2 text-xs leading-5 text-muted">
          No saved account matches {status.hostname}. Add that exact hostname to the account.
        </p>
      ) : null}

      {matches.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {matches.map((account) => (
            <AssistantAccount
              key={account.id}
              account={account}
              busy={busyId === account.id}
              onFill={() => void fill(account)}
            />
          ))}
        </ul>
      ) : null}

      {notice ? (
        <p role="status" className="mt-2 text-xs text-accent">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-xs leading-5 text-danger">
          {error}
        </p>
      ) : null}

      <button
        type="button"
        className="mt-2 text-[11px] font-medium text-muted underline-offset-2 hover:text-text hover:underline"
        onClick={() => {
          void allowSiteAccess()
            .then((granted) => {
              if (!granted) setError('Site access was not allowed. You can still fill the page that is open now.')
            })
            .catch(() => {
              setError('Site access was not allowed. You can still fill the page that is open now.')
            })
        }}
      >
        Watch verification pages
      </button>
    </section>
  )
}

function AssistantAccount({
  account,
  busy,
  onFill,
}: {
  account: AccountRecord
  busy: boolean
  onFill: () => void
}) {
  const live = useLiveTotp(account)
  return (
    <li className="flex items-center gap-2 rounded-2xl border border-line bg-ink/40 px-2.5 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">{account.issuer}</p>
        <p className="truncate text-[11px] text-muted">{accountLabel(account)}</p>
        <p className="mt-1 font-mono text-sm tracking-[0.18em] text-text">{live.code || '------'}</p>
      </div>
      <button
        type="button"
        disabled={busy || !live.code}
        onClick={onFill}
        className="shrink-0 rounded-xl bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-ink disabled:opacity-60"
      >
        {busy ? 'Filling…' : 'Fill code'}
      </button>
    </li>
  )
}

function StatusPill({ found, blocked }: { found: boolean; blocked: boolean }) {
  const label = blocked ? 'Unavailable' : found ? 'Code field' : 'No code field'
  return <span className="rounded-full border border-line px-2 py-1 text-[10px] font-medium text-muted">{label}</span>
}

function hostnameOf(url: string | undefined): string {
  if (!url) return ''
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return ''
  }
}
