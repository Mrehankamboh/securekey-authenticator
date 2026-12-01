import { LayoutGrid, Lock, Plus, Settings, SquareArrowOutUpRight, Star } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { AccountCard } from '@/components/AccountCard'
import { LoginAssistant } from '@/components/LoginAssistant'
import { AccountDetails } from '@/components/AccountDetails'
const AddAccountModal = lazy(() => import('@/components/AddAccountModal').then((module) => ({ default: module.AddAccountModal })))
import { BrandMark } from '@/components/BrandMark'
import { EmptyState } from '@/components/EmptyState'
import { LockScreen } from '@/components/LockScreen'
import { SearchBar } from '@/components/SearchBar'
import { SettingsPanel } from '@/components/SettingsPanel'
import { categoriesOf, filterAccounts, moveAccount, nextPosition, sortAccounts } from '@/services/account-organize'
import type { SortMode } from '@/services/account-organize'
import { fingerprintService } from '@/services/fingerprint.service'
import { DEFAULT_SETTINGS, loadSettings } from '@/services/settings.service'
import type { AppSettings } from '@/services/settings.service'
import { SESSION_STORAGE_KEY } from '@/services/session.service'
import { normalizeHostname } from '@/services/site-match'
import { VAULT_STORAGE_KEY } from '@/services/storage.service'
import { VaultError, vaultService } from '@/services/vault.service'
import type { VaultStatus } from '@/services/vault.service'
import type { AccountRecord } from '@/types/account'
import { openDashboard } from '@/utils/extension'
import type { AccountFormValues } from '@/utils/validation'
import { normalizeSecret } from '@/utils/validation'

type Surface = 'popup' | 'dashboard'

type Screen = { name: 'list' } | { name: 'details'; accountId: string }

type ModalState = { mode: 'add' } | { mode: 'edit'; accountId: string } | null

type Gate = 'loading' | VaultStatus | 'error'

type DashboardView = 'accounts' | 'settings'

export function AuthenticatorApp({ surface }: { surface: Surface }) {
  const [accounts, setAccounts] = useState<AccountRecord[]>([])
  const [query, setQuery] = useState('')
  const [screen, setScreen] = useState<Screen>({ name: 'list' })
  const [modal, setModal] = useState<ModalState>(null)
  const [status, setStatus] = useState('')
  const [gate, setGate] = useState<Gate>('loading')
  const [loadError, setLoadError] = useState('')
  const [lockError, setLockError] = useState('')
  const [lockBusy, setLockBusy] = useState(false)
  const [fingerprintOn, setFingerprintOn] = useState(false)
  const [migrationCount, setMigrationCount] = useState(0)
  const [sortMode, setSortMode] = useState<SortMode>('manual')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [view, setView] = useState<DashboardView>('accounts')
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkGroup, setBulkGroup] = useState('')

  useEffect(() => {
    void loadSettings().then(setSettings).catch(() => undefined)
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const next = await vaultService.status()
        if (!active) return
        if (next === 'setup') setMigrationCount(await vaultService.pendingPlainAccounts())
        if (next === 'unlocked') {
          const rows = await vaultService.loadUnlocked()
          if (!active) return
          if (!rows) {
            setAccounts([])
            setGate('locked')
            return
          }
          setAccounts(rows)
        }
        setGate(next)
      } catch {
        if (!active) return
        setAccounts([])
        setLoadError('The encrypted vault could not be read.')
        setGate('error')
      }
    })()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const storage = globalThis.chrome?.storage?.onChanged
    if (!storage) return
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'session' && SESSION_STORAGE_KEY in changes && changes[SESSION_STORAGE_KEY]?.newValue == null) {
        setAccounts([])
        setModal(null)
        setScreen({ name: 'list' })
        setGate('locked')
        return
      }
      if (area !== 'local' || !(VAULT_STORAGE_KEY in changes)) return
      void vaultService.loadUnlocked().then((rows) => {
        if (!rows) return
        setAccounts(rows)
      })
    }
    storage.addListener(onChanged)
    return () => storage.removeListener(onChanged)
  }, [])

  useEffect(() => {
    if (gate !== 'unlocked') return
    const mark = () => {
      void vaultService.touch()
    }
    mark()
    window.addEventListener('pointerdown', mark)
    window.addEventListener('keydown', mark)
    const id = window.setInterval(() => {
      void vaultService.status().then((next) => {
        if (next === 'unlocked') return
        setAccounts([])
        setModal(null)
        setScreen({ name: 'list' })
        setGate(next)
      })
    }, 15_000)
    return () => {
      window.removeEventListener('pointerdown', mark)
      window.removeEventListener('keydown', mark)
      window.clearInterval(id)
    }
  }, [gate])

  useEffect(() => {
    if (gate !== 'locked') return
    let active = true
    void fingerprintService.status().then((ready) => {
      if (active) setFingerprintOn(ready.supported)
    }).catch(() => {
      if (active) setFingerprintOn(false)
    })
    return () => {
      active = false
    }
  }, [gate])

  useEffect(() => {
    if (!status) return
    const id = window.setTimeout(() => setStatus(''), 2800)
    return () => window.clearTimeout(id)
  }, [status])

  const categories = useMemo(() => categoriesOf(accounts), [accounts])
  const visible = useMemo(
    () => sortAccounts(filterAccounts(accounts, { query, category: categoryFilter, favorites: favoritesOnly }), sortMode),
    [accounts, categoryFilter, favoritesOnly, query, sortMode],
  )
  const canReorder = sortMode === 'manual' && query.trim() === '' && categoryFilter === '' && !favoritesOnly

  const selected = screen.name === 'details' ? accounts.find((account) => account.id === screen.accountId) : undefined
  const editing = modal?.mode === 'edit' ? accounts.find((account) => account.id === modal.accountId) : undefined

  function lockNow() {
    setAccounts([])
    setQuery('')
    setModal(null)
    setScreen({ name: 'list' })
    setGate('locked')
  }

  async function commit(next: AccountRecord[]) {
    const previous = accounts
    setAccounts(next)
    try {
      await vaultService.saveAccounts(next)
      setLoadError('')
    } catch (error) {
      const rows = await vaultService.loadUnlocked()
      if (!rows) {
        lockNow()
        throw new VaultError('Unlock the extension first.')
      }
      setAccounts(rows.length ? rows : previous)
      throw error instanceof Error ? error : new Error('Accounts could not be saved.')
    }
  }

  async function submitPassword(password: string) {
    setLockBusy(true)
    setLockError('')
    try {
      const rows = gate === 'setup' ? await vaultService.createPassword(password) : await vaultService.unlock(password)
      setAccounts(rows)
      setGate('unlocked')
    } catch (error) {
      setLockError(error instanceof VaultError ? error.message : 'The vault could not be opened.')
    } finally {
      setLockBusy(false)
    }
  }

  async function submitFingerprint() {
    setLockBusy(true)
    setLockError('')
    try {
      const ready = await fingerprintService.status()
      if (!ready.enabled) {
        setLockError('Windows fingerprint is ready. Unlock with your master password, open Settings, and tap Turn on fingerprint unlock.')
        return
      }
      const rows = await vaultService.unlockWithFingerprint()
      setAccounts(rows)
      setGate('unlocked')
    } catch (error) {
      setLockError(error instanceof VaultError ? error.message : 'Fingerprint unlock could not open the vault. Use your master password.')
    } finally {
      setLockBusy(false)
    }
  }

  async function lockExtension() {
    await vaultService.lock()
    lockNow()
  }

  async function saveAccount(values: AccountFormValues) {
    const secret = normalizeSecret(values.secret)
    if (modal?.mode === 'edit' && editing) {
      const next = accounts.map((account) =>
        account.id === editing.id ? accountFrom(account.id, values, secret || account.secret, account) : account,
      )
      await commit(next)
      setStatus('Account updated.')
    } else {
      const account = accountFrom(crypto.randomUUID(), values, secret)
      account.createdAt = Date.now()
      account.position = nextPosition(accounts)
      await commit([account, ...accounts])
      setStatus('Account saved.')
    }
    setModal(null)
  }

  const openAccount = useCallback((accountId: string) => {
    setScreen({ name: 'details', accountId })
  }, [])

  const toggleFavorite = useCallback(
    (accountId: string) => {
      const next = accounts.map((account) =>
        account.id === accountId ? { ...account, favorite: account.favorite === true ? undefined : true } : account,
      )
      void commit(next).catch(() => setStatus('The account could not be updated.'))
    },
    [accounts],
  )

  const reorder = useCallback(
    (accountId: string, direction: -1 | 1) => {
      void commit(moveAccount(accounts, accountId, direction)).catch(() => setStatus('The account could not be moved.'))
    },
    [accounts],
  )

  const toggleSelect = useCallback((accountId: string) => {
    setSelectedIds((current) =>
      current.includes(accountId) ? current.filter((id) => id !== accountId) : [...current, accountId],
    )
  }, [])

  async function removeSelected() {
    if (selectedIds.length === 0) return
    const confirmed = window.confirm(`Remove ${selectedIds.length} selected account${selectedIds.length === 1 ? '' : 's'}?`)
    if (!confirmed) return
    await commit(accounts.filter((account) => !selectedIds.includes(account.id)))
    setSelectedIds([])
    setSelecting(false)
    setStatus('Accounts removed.')
  }

  async function assignGroup() {
    const name = bulkGroup.trim()
    if (!name || name.length > 32 || selectedIds.length === 0) return
    await commit(
      accounts.map((account) => (selectedIds.includes(account.id) ? { ...account, category: name } : account)),
    )
    setBulkGroup('')
    setStatus('Group updated.')
  }

  async function removeAccount(accountId: string) {
    await commit(accounts.filter((account) => account.id !== accountId))
    setScreen({ name: 'list' })
    setStatus('Account removed.')
  }

  const list = (
    <div className={surface === 'popup' ? 'space-y-2.5' : 'space-y-4'}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">On this device</p>
        <span className="chip chip-on">{accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}</span>
      </div>
      {gate === 'unlocked' ? <LoginAssistant surface={surface} accounts={accounts} /> : null}
      {accounts.length > 0 ? (
        <>
          <SearchBar value={query} onChange={setQuery} />
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Sort accounts"
              className="control flex-1"
              value={sortMode}
              onChange={(event) => setSortMode(event.target.value as SortMode)}
            >
              <option value="manual">Manual order</option>
              <option value="name">Name</option>
              <option value="recent">Recently added</option>
            </select>
            <select
              aria-label="Filter by group"
              className="control flex-1"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="">All groups</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-pressed={favoritesOnly}
              onClick={() => setFavoritesOnly((current) => !current)}
              className={favoritesOnly ? 'chip chip-on inline-flex items-center gap-1' : 'chip inline-flex items-center gap-1'}
            >
              <Star size={11} aria-hidden="true" />
              Favorites
            </button>
          </div>
          {surface === 'dashboard' ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="chip"
                onClick={() => {
                  setSelecting((current) => !current)
                  setSelectedIds([])
                }}
              >
                {selecting ? 'Done' : 'Select'}
              </button>
              {selecting ? (
                <>
                  <button type="button" className="rounded-lg px-2 py-1.5 text-xs text-danger" onClick={() => void removeSelected()}>
                    Remove selected
                  </button>
                  <input
                    aria-label="Group for selected accounts"
                    className="control w-36"
                    value={bulkGroup}
                    maxLength={32}
                    placeholder="Group name"
                    onChange={(event) => setBulkGroup(event.target.value)}
                  />
                  <button type="button" className="rounded-lg px-2 py-1.5 text-xs text-muted" onClick={() => void assignGroup()}>
                    Assign group
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
      {status ? (
        <p role="status" className="text-xs text-accent">
          {status}
        </p>
      ) : null}
      {loadError ? (
        <p role="alert" className="text-xs text-danger">
          {loadError}
        </p>
      ) : null}
      {visible.length === 0 ? (
        <EmptyState
          title={accounts.length === 0 ? 'No accounts yet' : 'No matching accounts'}
          body={
            accounts.length === 0
              ? 'Add an account manually or scan an authenticator QR code.'
              : 'Try a different name, issuer, or group.'
          }
        />
      ) : (
        <div className={surface === 'dashboard' ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-3'}>
          {visible.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              onOpen={openAccount}
              onToggleFavorite={toggleFavorite}
              onMove={canReorder ? reorder : undefined}
              selected={selectedIds.includes(account.id)}
              onSelect={surface === 'dashboard' && selecting ? toggleSelect : undefined}
              grouped={settings.codeStyle !== 'plain'}
            />
          ))}
        </div>
      )}
    </div>
  )

  useEffect(() => {
    if (gate !== 'unlocked' || screen.name !== 'details') return
    if (!accounts.some((account) => account.id === screen.accountId)) setScreen({ name: 'list' })
  }, [accounts, gate, screen])

  const content =
    gate === 'loading' ? (
      <p role="status" className="text-xs text-muted">
        Loading accounts…
      </p>
    ) : gate === 'error' ? (
      <p role="alert" className="text-xs leading-5 text-danger">
        {loadError} Forgetting the master password cannot be bypassed.
      </p>
    ) : gate === 'setup' || gate === 'locked' ? (
      <LockScreen
        mode={gate === 'setup' ? 'setup' : 'unlock'}
        busy={lockBusy}
        error={lockError}
        migrationCount={migrationCount}
        fingerprint={gate === 'locked' && fingerprintOn}
        onFingerprint={() => void submitFingerprint()}
        onSubmit={(password) => void submitPassword(password)}
      />
    ) : surface === 'dashboard' && view === 'settings' ? (
      gate === 'unlocked' ? (
        <SettingsPanel
          settings={settings}
          accounts={accounts}
          onSettings={setSettings}
          onRestore={async (next) => {
            await commit(next)
            setStatus('Backup restored.')
          }}
        />
      ) : (
        <p className="text-sm text-muted">Unlock SecureKey before opening settings.</p>
      )
    ) : screen.name === 'details' && selected ? (
      <AccountDetails
        account={selected}
        onBack={() => setScreen({ name: 'list' })}
        onEdit={() => setModal({ mode: 'edit', accountId: selected.id })}
        onRemove={() => void removeAccount(selected.id)}
        grouped={settings.codeStyle !== 'plain'}
      />
    ) : (
      list
    )

  const unlocked = gate === 'unlocked'

  return (
    <>
      {surface === 'popup' ? (
        <PopupShell
          onOpenDashboard={openDashboard}
          onAdd={() => setModal({ mode: 'add' })}
          onLock={unlocked ? () => void lockExtension() : undefined}
          showAdd={unlocked && screen.name === 'list' && modal === null}
        >
          {content}
        </PopupShell>
      ) : (
        <DashboardShell
          onAdd={() => setModal({ mode: 'add' })}
          onLock={unlocked ? () => void lockExtension() : undefined}
          showAdd={unlocked && screen.name === 'list' && view === 'accounts'}
          view={view}
          onView={setView}
        >
          {content}
        </DashboardShell>
      )}
      {modal ? (
        <Suspense fallback={null}>
        <AddAccountModal
          mode={modal.mode}
          surface={surface}
          initialValues={
            editing
              ? {
                  accountName: editing.accountName,
                  issuer: editing.issuer,
                  username: editing.username,
                  algorithm: editing.algorithm,
                  digits: editing.digits,
                  period: editing.period,
                  website: editing.domains?.[0] ?? '',
                  includeSubdomains: editing.includeSubdomains === true,
                  category: editing.category ?? '',
                  favorite: editing.favorite === true,
                }
              : undefined
          }
          categories={categories}
          onClose={() => setModal(null)}
          onSave={saveAccount}
        />
        </Suspense>
      ) : null}
    </>
  )
}

function PopupShell({
  children,
  onOpenDashboard,
  onAdd,
  onLock,
  showAdd,
}: {
  children: ReactNode
  onOpenDashboard: () => void
  onAdd: () => void
  onLock?: () => void
  showAdd: boolean
}) {
  return (
    <div className="surface-bg flex h-full flex-col text-text">
      <header className="flex items-center justify-between gap-3 px-3.5 pt-3 pb-2">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <div>
            <p className="text-[10px] font-semibold tracking-[0.18em] text-accent uppercase">SecureKey</p>
            <p className="text-sm font-semibold tracking-tight">Authenticator</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {onLock ? <LockButton onClick={onLock} /> : null}
          <button
            type="button"
            onClick={onOpenDashboard}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-ink/40 px-2 py-1.5 text-[11px] font-semibold text-muted transition duration-200 hover:border-accent/40 hover:text-text"
          >
            <SquareArrowOutUpRight size={13} aria-hidden="true" />
            Dashboard
          </button>
        </div>
      </header>
      <div className="scroll-pane min-h-0 flex-1 overflow-y-auto px-3.5 pb-3">{children}</div>
      {showAdd ? (
        <footer className="px-3.5 pt-1 pb-3">
          <AddButton onClick={onAdd} />
        </footer>
      ) : null}
    </div>
  )
}

function DashboardShell({
  children,
  onAdd,
  onLock,
  showAdd,
  view,
  onView,
}: {
  children: ReactNode
  onAdd: () => void
  onLock?: () => void
  showAdd: boolean
  view: DashboardView
  onView: (view: DashboardView) => void
}) {
  return (
    <div className="surface-bg min-h-screen text-text">
      <div className="mx-auto grid min-h-screen max-w-7xl md:grid-cols-[260px_1fr]">
        <aside className="flex flex-col border-b border-line/80 bg-panel/35 px-4 py-5 backdrop-blur-md md:min-h-screen md:border-r md:border-b-0 md:px-4 md:py-6">
          <div className="flex items-center gap-2.5 px-2">
            <BrandMark />
            <div>
              <p className="text-[10px] font-semibold tracking-[0.18em] text-accent uppercase">SecureKey</p>
              <p className="text-sm font-semibold tracking-tight">Authenticator</p>
            </div>
          </div>
          <nav className="mt-8 space-y-1.5" aria-label="Dashboard">
            <button
              type="button"
              aria-current={view === 'accounts' ? 'page' : undefined}
              onClick={() => onView('accounts')}
              className={navClass(view === 'accounts')}
            >
              <LayoutGrid size={16} aria-hidden="true" />
              Accounts
            </button>
            <button
              type="button"
              aria-current={view === 'settings' ? 'page' : undefined}
              onClick={() => onView('settings')}
              className={navClass(view === 'settings')}
            >
              <Settings size={16} aria-hidden="true" />
              Settings
            </button>
          </nav>
          <div className="glass mt-6 rounded-3xl px-3.5 py-3 text-[11px] leading-5 text-muted md:mt-auto">
            Codes stay on this device and are encrypted with your master password. If you forget that password, the accounts cannot be recovered. Backups use a separate password.
          </div>
        </aside>
        <main className="px-4 py-6 sm:px-8 lg:px-10">
          <div className="mb-6 flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.18em] text-accent uppercase">Vault</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight">{view === 'settings' ? 'Settings' : 'Accounts'}</h1>
              <p className="mt-1 text-sm text-muted">
                {view === 'settings' ? 'Theme, lock, fingerprint, and encrypted backup.' : 'Local codes, encrypted before they are saved.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {onLock ? <LockButton onClick={onLock} /> : null}
              {showAdd ? (
                <div className="hidden sm:block">
                  <AddButton onClick={onAdd} />
                </div>
              ) : null}
            </div>
          </div>
          <div className={view === 'settings' ? 'max-w-3xl' : ''}>{children}</div>
          {showAdd ? (
            <div className="mt-4 sm:hidden">
              <AddButton onClick={onAdd} />
            </div>
          ) : null}
        </main>
      </div>
    </div>
  )
}

function accountFrom(id: string, values: AccountFormValues, secret: string, previous?: AccountRecord): AccountRecord {
  const host = normalizeHostname(values.website)
  const category = values.category.trim()
  const account: AccountRecord = {
    id,
    accountName: values.accountName.trim(),
    issuer: values.issuer.trim(),
    username: values.username.trim(),
    algorithm: values.algorithm,
    digits: values.digits,
    period: values.period,
    secret,
  }
  if (host) {
    account.domains = [host]
    if (values.includeSubdomains) account.includeSubdomains = true
  }
  if (category) account.category = category
  if (values.favorite) account.favorite = true
  if (previous?.position !== undefined) account.position = previous.position
  if (previous?.createdAt !== undefined) account.createdAt = previous.createdAt
  return account
}

function navClass(active: boolean) {
  return active
    ? 'flex w-full items-center gap-2.5 rounded-2xl bg-accent/12 px-3 py-2.5 text-left text-sm font-semibold text-text'
    : 'flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm text-muted transition duration-200 hover:bg-black/5 hover:text-text'
}

function LockButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-ink/40 px-2.5 py-1.5 text-[11px] font-semibold text-muted transition duration-200 hover:border-accent/40 hover:text-text"
    >
      <Lock size={13} aria-hidden="true" />
      Lock
    </button>
  )
}

function AddButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-accent px-3.5 py-2.5 text-sm font-semibold text-ink shadow-[0_10px_24px_rgba(62,224,176,0.22)] transition duration-200 hover:brightness-110 focus-visible:outline-white sm:w-auto"
    >
      <Plus size={16} aria-hidden="true" />
      Add account
    </button>
  )
}
