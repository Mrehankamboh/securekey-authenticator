import { ArrowDownToLine, Check, Cloud, Lock, Pencil, PanelsTopLeft, Plus } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AccountCard } from '@/components/AccountCard'
import { LoginAssistant } from '@/components/LoginAssistant'
import { AccountDetails } from '@/components/AccountDetails'
import type { AccountFormDraft } from '@/components/AddAccountModal'
const AddAccountModal = lazy(() => import('@/components/AddAccountModal').then((module) => ({ default: module.AddAccountModal })))
const ImportAccounts = lazy(() => import('@/components/ImportAccounts').then((module) => ({ default: module.ImportAccounts })))
import { BrandMark } from '@/components/BrandMark'
import { DashboardFrame } from '@/components/DashboardHome'
import type { DashboardView } from '@/components/DashboardHome'
import { EmptyState } from '@/components/EmptyState'
import { useFlipList } from '@/hooks/useFlipList'
import { LockScreen } from '@/components/LockScreen'
import { SearchBar } from '@/components/SearchBar'
import { SettingsPanel } from '@/components/SettingsPanel'
import { Wallpaper } from '@/components/Wallpaper'
import { formatAgo, readBackupStamp } from '@/services/backup-stamp'
import { categoriesOf, filterAccounts, moveAccount, nextPosition, sortAccounts } from '@/services/account-organize'
import { planVaultImport } from '@/services/import-preview'
import type { ImportDraft } from '@/services/import-preview'
import type { SortMode } from '@/services/account-organize'
import { fingerprintService } from '@/services/fingerprint.service'
import { DEFAULT_SETTINGS, loadSettings } from '@/services/settings.service'
import type { AppSettings } from '@/services/settings.service'
import { SESSION_STORAGE_KEY } from '@/services/session.service'
import { normalizeHostname } from '@/services/site-match'
import { VAULT_STORAGE_KEY } from '@/services/storage.service'
import { refreshTotpClock } from '@/hooks/totpClock'
import { VaultError, vaultService } from '@/services/vault.service'
import type { VaultStatus } from '@/services/vault.service'
import type { AccountRecord } from '@/types/account'
import { openDashboard } from '@/utils/extension'
import type { AccountFormValues } from '@/utils/validation'
import { normalizeSecret } from '@/utils/validation'

type Surface = 'popup' | 'dashboard'

type Screen = { name: 'list' } | { name: 'details'; accountId: string }

type FormState = ({ mode: 'add'; method: 'manual' | 'scan' } | { mode: 'edit'; accountId: string }) & { draft?: AccountFormDraft }

type ModalState = FormState | null

type Gate = 'loading' | VaultStatus | 'error'

export function AuthenticatorApp({ surface }: { surface: Surface }) {
  const [accounts, setAccounts] = useState<AccountRecord[]>([])
  const [query, setQuery] = useState('')
  const [screen, setScreen] = useState<Screen>({ name: 'list' })
  const [modal, setModal] = useState<ModalState>(null)
  const [pendingAdd, setPendingAdd] = useState<'manual' | 'scan' | null>(null)
  // The half-filled form on screen, and the one waiting for the vault to be unlocked again.
  // Both live only in this page's memory and never hold the secret key.
  const openForm = useRef<FormState | null>(null)
  const [keptForm, setKeptForm] = useState<FormState | null>(null)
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
  const [view, setView] = useState<DashboardView>('home')
  const [editMode, setEditMode] = useState(false)
  const [backupLabel, setBackupLabel] = useState('Never')
  const [assistReady, setAssistReady] = useState(true)
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkGroup, setBulkGroup] = useState('')

  useEffect(() => {
    void loadSettings().then(setSettings).catch(() => undefined)
  }, [])

  /** Locking takes the form off the screen. Keep its text so it can come back after unlocking. */
  const closeFormForLock = useCallback(() => {
    if (openForm.current) setKeptForm(openForm.current)
    openForm.current = null
    setModal(null)
  }, [])

  function closeForm() {
    openForm.current = null
    setModal(null)
  }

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
        closeFormForLock()
        setScreen({ name: 'list' })
        setGate('locked')
        return
      }
      if (area !== 'local' || !(VAULT_STORAGE_KEY in changes)) return
      void vaultService.loadUnlocked(false).then((rows) => {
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
        closeFormForLock()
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
    if (typeof localStorage === 'undefined') return
    const saved = localStorage.getItem('securekey.assist.ready')
    if (saved === '0') setAssistReady(false)
    const nav = localStorage.getItem('securekey.nav')
    if (nav === 'backup' || nav === 'settings' || nav === 'assistant' || nav === 'about' || nav === 'home' || nav === 'import') {
      setView(nav)
      localStorage.removeItem('securekey.nav')
    }
    void readBackupStamp().then((stamp) => {
      if (stamp) setBackupLabel(formatAgo(stamp))
    })
  }, [])

  useEffect(() => {
    if (gate !== 'unlocked') return
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        document.getElementById(surface === 'dashboard' ? 'securekey-search-dash' : 'securekey-search')?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [gate, surface])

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
  const flipRef = useFlipList<HTMLDivElement>(visible.map((account) => account.id).join(','))
  const canReorder = sortMode === 'manual' && query.trim() === '' && categoryFilter === '' && !favoritesOnly

  const selected = screen.name === 'details' ? accounts.find((account) => account.id === screen.accountId) : undefined
  const editing = modal?.mode === 'edit' ? accounts.find((account) => account.id === modal.accountId) : undefined

  async function refreshVault() {
    refreshTotpClock()
    const stamp = await readBackupStamp()
    setBackupLabel(stamp ? formatAgo(stamp) : 'Never')
    const rows = await vaultService.loadUnlocked()
    if (!rows) {
      lockNow()
      return
    }
    setAccounts(rows)
    setLoadError('')
    await vaultService.touch()
  }

  function lockNow() {
    setAccounts([])
    setQuery('')
    closeFormForLock()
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

  /**
   * A locked vault cannot save. Opening the add form there used to let someone
   * type a secret that was then dropped without a word. Unlock first instead,
   * and open the form once the vault is open.
   */
  function openAdd(method: 'manual' | 'scan') {
    if (gate === 'unlocked') {
      setModal({ mode: 'add', method })
      return
    }
    // A half-filled add form is already waiting: that one comes back instead of an empty one.
    if (keptForm?.mode !== 'add') {
      setKeptForm(null)
      setPendingAdd(method)
    }
    setView('home')
    setScreen({ name: 'list' })
  }

  // Open a waiting add form as soon as the vault is open, however it was unlocked.
  useEffect(() => {
    if (gate !== 'unlocked' || !pendingAdd) return
    setModal({ mode: 'add', method: pendingAdd })
    setPendingAdd(null)
  }, [gate, pendingAdd])

  // Bring back the form that was open when the vault locked. An edit only returns
  // while its account is still there.
  useEffect(() => {
    if (gate !== 'unlocked' || !keptForm) return
    setKeptForm(null)
    if (keptForm.mode === 'edit' && !accounts.some((account) => account.id === keptForm.accountId)) return
    setModal(keptForm)
  }, [accounts, gate, keptForm])

  function changeView(next: DashboardView) {
    setPendingAdd(null)
    setView(next)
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
        setLockError('Fingerprint unlock is not on yet. Unlock with your master password, open Settings, and tap Turn on fingerprint unlock.')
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

  async function importSelected(drafts: ImportDraft[]) {
    const status = await vaultService.status()
    if (status !== 'unlocked') {
      return { imported: 0, failed: 0, skippedDuplicates: 0, needsUnlock: true }
    }
    const latest = await vaultService.loadUnlocked(false)
    if (!latest) return { imported: 0, failed: 0, skippedDuplicates: 0, needsUnlock: true }
    const plan = planVaultImport(drafts, latest, drafts.map(() => crypto.randomUUID()), Date.now())
    if (plan.imported > 0) {
      await commit(plan.accounts)
      setStatus(plan.imported === 1 ? 'Account saved.' : `${plan.imported} accounts saved.`)
    }
    return { imported: plan.imported, failed: plan.failed, skippedDuplicates: plan.skippedDuplicates, needsUnlock: false }
  }

  async function unlockForImport(password: string): Promise<boolean> {
    setLockBusy(true)
    setLockError('')
    try {
      const status = await vaultService.status()
      const rows = status === 'setup' ? await vaultService.createPassword(password) : await vaultService.unlock(password)
      setAccounts(rows)
      setGate('unlocked')
      return true
    } catch (error) {
      setLockError(error instanceof VaultError ? error.message : 'The vault could not be opened.')
      return false
    } finally {
      setLockBusy(false)
    }
  }

  async function unlockImportWithFingerprint(): Promise<boolean> {
    setLockBusy(true)
    setLockError('')
    try {
      const rows = await vaultService.unlockWithFingerprint()
      setAccounts(rows)
      setGate('unlocked')
      return true
    } catch (error) {
      setLockError(error instanceof VaultError ? error.message : 'Fingerprint unlock could not open the vault. Use your master password.')
      return false
    } finally {
      setLockBusy(false)
    }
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
    closeForm()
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
    <div className="popup-list">
      <div className="popup-fixed">
      <SearchBar value={query} onChange={setQuery} shortcut />
      {gate === 'unlocked' ? <LoginAssistant surface="popup" accounts={accounts} quiet enabled={assistReady} /> : null}
      {surface === 'popup' && editMode ? (
        <div className="motion-rise flex flex-wrap items-center gap-1.5">
          <button type="button" className={selecting ? 'chip chip-on' : 'chip'} onClick={() => { setSelecting((current) => !current); setSelectedIds([]) }}>
            {selecting ? 'Done' : 'Select'}
          </button>
          {selecting ? (
            <>
              <button type="button" className="motion-pop btn btn-sm btn-danger" onClick={() => void removeSelected()}>
                Remove selected
              </button>
              <input
                aria-label="Group for selected accounts"
                className="motion-pop field h-7 w-24 rounded-full text-xs"
                value={bulkGroup}
                maxLength={32}
                placeholder="Group"
                onChange={(event) => setBulkGroup(event.target.value)}
              />
              <button type="button" className="motion-pop btn btn-sm btn-glass" onClick={() => void assignGroup()}>
                Assign
              </button>
            </>
          ) : (
            <span className="text-xs text-muted">Reorder or edit accounts below.</span>
          )}
        </div>
      ) : null}
      {status ? (
        <p role="status" className="hud hud-popup">
          <Check size={14} className="text-good" aria-hidden="true" />
          {status}
        </p>
      ) : null}
      {loadError ? (
        <p role="alert" className="text-xs text-danger">
          {loadError}
        </p>
      ) : null}
      </div>
      <div className="popup-accounts">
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
        <div ref={flipRef} className="group-list">
          {visible.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              layout="popup"
              editing={editMode}
              onOpen={openAccount}
              onEdit={(accountId) => setModal({ mode: 'edit', accountId })}
              onToggleFavorite={toggleFavorite}
              onMove={editMode && canReorder ? reorder : undefined}
              selected={selectedIds.includes(account.id)}
              onSelect={editMode && selecting ? toggleSelect : undefined}
              grouped={settings.codeStyle !== 'plain'}
            />
          ))}
        </div>
      )}
      </div>
    </div>
  )

  useEffect(() => {
    if (gate !== 'unlocked' || screen.name !== 'details') return
    if (!accounts.some((account) => account.id === screen.accountId)) setScreen({ name: 'list' })
  }, [accounts, gate, screen])

  const content =
    gate === 'loading' ? (
      <p role="status" className="pt-10 text-center text-[13px] text-muted">
        Loading accounts…
      </p>
    ) : gate === 'error' ? (
      <p role="alert" className="card px-4 py-3 text-[13px] leading-5 text-danger">
        {loadError} Forgetting the master password cannot be bypassed.
      </p>
    ) : surface === 'dashboard' && view === 'import' ? (
      <Suspense fallback={<p className="text-sm text-muted">Loading import…</p>}>
        <ImportAccounts
          existing={accounts.map((account) => ({ issuer: account.issuer, secret: account.secret }))}
          locked={gate !== 'unlocked'}
          unlockMode={gate === 'setup' ? 'setup' : 'unlock'}
          unlockBusy={lockBusy}
          unlockError={lockError}
          migrationCount={migrationCount}
          fingerprint={gate !== 'unlocked' && fingerprintOn}
          onUnlock={unlockForImport}
          onFingerprint={() => unlockImportWithFingerprint()}
          onManual={() => openAdd('manual')}
          onImport={importSelected}
          onDashboard={() => {
            setView('home')
            setScreen({ name: 'list' })
            setQuery('')
          }}
          onViewImported={() => {
            setView('home')
            setScreen({ name: 'list' })
            setQuery('')
          }}
        />
      </Suspense>
    ) : gate === 'setup' || gate === 'locked' ? (
      <LockScreen
        mode={gate === 'setup' ? 'setup' : 'unlock'}
        busy={lockBusy}
        error={lockError}
        migrationCount={migrationCount}
        notice={
          pendingAdd
            ? gate === 'setup'
              ? 'Create the master password first. The add-account form opens after that.'
              : 'Unlock SecureKey first. The add-account form opens after that.'
            : keptForm
              ? 'SecureKey locked while a form was open. Unlock it to get your text back.'
              : undefined
        }
        fingerprint={gate === 'locked' && fingerprintOn}
        onFingerprint={() => void submitFingerprint()}
        onSubmit={(password) => void submitPassword(password)}
      />
    ) : surface === 'dashboard' && (view === 'settings' || view === 'backup') ? (
      gate === 'unlocked' ? (
        <SettingsPanel
          settings={settings}
          accounts={accounts}
          section={view === 'backup' ? 'backup' : 'full'}
          onSettings={setSettings}
          onRestore={async (next) => {
            await commit(next)
            setBackupLabel('Just now')
            setStatus('Backup restored.')
          }}
        />
      ) : (
        <p className="text-[13px] text-muted">Unlock SecureKey before opening settings.</p>
      )
    ) : surface === 'dashboard' && view === 'assistant' ? (
      <LoginAssistant surface="dashboard" accounts={accounts} enabled={assistReady} />
    ) : surface === 'dashboard' && view === 'about' ? (
      <AboutPanel />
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

  const showVaultHome = view === 'home' && unlocked && screen.name === 'list'

  return (
    <>
      {surface === 'popup' ? (
        <PopupFrame
          unlocked={unlocked}
          onOpenDashboard={() => openDashboard()}
          onBackup={() => openDashboard('backup')}
          onImport={() => openDashboard('import')}
          onAdd={() => openAdd('manual')}
          onLock={unlocked ? () => void lockExtension() : undefined}
          editMode={editMode}
          onToggleEdit={() => {
            if (screen.name === 'details' && selected) setModal({ mode: 'edit', accountId: selected.id })
            else setEditMode((current) => !current)
          }}
          showDock={unlocked && modal === null}
        >
          {content}
        </PopupFrame>
      ) : (
        <DashboardFrame
          view={view}
          onView={changeView}
          unlocked={unlocked}
          onLock={unlocked ? () => void lockExtension() : undefined}
          onRefresh={unlocked ? refreshVault : undefined}
          accounts={accounts}
          visible={visible}
          query={query}
          onQuery={setQuery}
          sortMode={sortMode}
          onSort={setSortMode}
          favoritesOnly={favoritesOnly}
          onFavorites={setFavoritesOnly}
          categories={categories}
          categoryFilter={categoryFilter}
          onCategory={setCategoryFilter}
          settings={settings}
          backupLabel={backupLabel}
          assistReady={assistReady}
          onAssist={(value) => {
            setAssistReady(value)
            localStorage.setItem('securekey.assist.ready', value ? '1' : '0')
          }}
          onOpen={openAccount}
          onToggleFavorite={toggleFavorite}
          onAdd={() => openAdd('manual')}
          onScan={() => openAdd('scan')}
          onSelect={toggleSelect}
          selectedIds={selectedIds}
          selecting={selecting}
          grouped={settings.codeStyle !== 'plain'}
          status={status}
          loadError={loadError}
          detail={showVaultHome ? undefined : view === 'home' ? content : undefined}
        >
          {content}
        </DashboardFrame>
      )}
      {modal ? (
        <Suspense fallback={null}>
        <AddAccountModal
          mode={modal.mode}
          surface={surface}
          startMethod={modal.mode === 'add' ? modal.method : 'manual'}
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
          draft={modal.draft}
          onDraft={(draft) => {
            const form: FormState = modal.mode === 'edit' ? { mode: 'edit', accountId: modal.accountId } : { mode: 'add', method: 'manual' }
            openForm.current = draft ? { ...form, draft } : null
          }}
          categories={categories}
          onClose={closeForm}
          onSave={saveAccount}
        />
        </Suspense>
      ) : null}
    </>
  )
}

function PopupFrame({
  children,
  unlocked,
  onOpenDashboard,
  onBackup,
  onImport,
  onAdd,
  onLock,
  editMode,
  onToggleEdit,
  showDock,
}: {
  children: ReactNode
  unlocked: boolean
  onOpenDashboard: () => void
  onBackup: () => void
  onImport: () => void
  onAdd: () => void
  onLock?: () => void
  editMode: boolean
  onToggleEdit: () => void
  showDock: boolean
}) {
  return (
    <div className="popup-shell text-text">
      <Wallpaper />
      <header className="popup-head">
        <div className="flex items-center gap-2.5">
          <BrandMark size="sm" />
          <p className="text-[15px] font-semibold tracking-tight">SecureKey</p>
          {unlocked ? (
            <span className="capsule capsule-good" title="Codes are visible until SecureKey locks">
              <span className="size-1.5 rounded-full bg-good" aria-hidden="true" />
              Unlocked
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          {unlocked && onLock ? (
            <button type="button" aria-label="Lock" title="Lock SecureKey now" onClick={onLock} className="icon-btn">
              <Lock size={14} aria-hidden="true" />
            </button>
          ) : null}
          <button type="button" aria-label="Open dashboard" title="Open the dashboard" onClick={onOpenDashboard} className="icon-btn">
            <PanelsTopLeft size={15} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className="popup-body">{children}</div>
      {showDock ? (
        <footer className="dock">
          <button type="button" aria-pressed={editMode} aria-label="Edit" title={editMode ? 'Finish editing' : 'Edit, reorder, or group accounts'} onClick={onToggleEdit} className="icon-btn icon-btn-bare">
            <Pencil size={15} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Import accounts" title="Import accounts" onClick={onImport} className="icon-btn icon-btn-bare">
            <ArrowDownToLine size={15} aria-hidden="true" />
          </button>
          <button type="button" onClick={onAdd} className="btn btn-accent h-9 flex-1">
            <Plus size={15} strokeWidth={2.4} aria-hidden="true" />
            Add Account
          </button>
          <button type="button" aria-label="Backup" title="Back up or restore" onClick={onBackup} className="icon-btn icon-btn-bare">
            <Cloud size={15} aria-hidden="true" />
          </button>
        </footer>
      ) : null}
    </div>
  )
}

function AboutPanel() {
  return (
    <section className="card max-w-2xl p-5">
      <div className="flex items-center gap-3.5">
        <BrandMark size="lg" />
        <div>
          <p className="text-[17px] font-semibold tracking-tight">SecureKey Authenticator</p>
          <p className="text-[13px] text-muted">Version 1.0.0</p>
        </div>
      </div>
      <p className="mt-4 text-[13px] leading-6 text-muted">Codes are generated on this device and are not sent to a server.</p>
      <p className="mt-1 text-[13px] leading-6 text-muted">Secrets stay in the encrypted vault. Backups are a separate encrypted file. The login assistant sends only an approved code to the open site.</p>
    </section>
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
