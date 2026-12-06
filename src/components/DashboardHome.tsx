import {
  ArrowDownToLine,
  Check,
  Cloud,
  Info,
  KeyRound,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  Settings,
  UserRoundPlus,
  Zap,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { AccountCard } from '@/components/AccountCard'
import { BrandMark } from '@/components/BrandMark'
import { EmptyState } from '@/components/EmptyState'
import { useFlipList } from '@/hooks/useFlipList'
import { SearchBar } from '@/components/SearchBar'
import { Wallpaper } from '@/components/Wallpaper'
import type { SortMode } from '@/services/account-organize'
import type { AppSettings } from '@/services/settings.service'
import type { AccountRecord } from '@/types/account'

export type DashboardView = 'home' | 'assistant' | 'backup' | 'settings' | 'about' | 'import'

interface DashboardHomeProps {
  view: DashboardView
  onView: (view: DashboardView) => void
  unlocked: boolean
  onLock?: () => void
  onRefresh?: () => Promise<void> | void
  accounts: AccountRecord[]
  visible: AccountRecord[]
  query: string
  onQuery: (value: string) => void
  sortMode: SortMode
  onSort: (mode: SortMode) => void
  favoritesOnly: boolean
  onFavorites: (value: boolean) => void
  categories: string[]
  categoryFilter: string
  onCategory: (value: string) => void
  settings: AppSettings
  backupLabel: string
  assistReady: boolean
  onAssist: (value: boolean) => void
  onOpen: (accountId: string) => void
  onToggleFavorite: (accountId: string) => void
  onAdd: () => void
  onScan: () => void
  onSelect?: (accountId: string) => void
  selectedIds: string[]
  selecting: boolean
  grouped: boolean
  status: string
  loadError: string
  detail?: ReactNode
  children?: ReactNode
}

const TITLES: Record<DashboardView, string> = {
  home: 'Accounts',
  import: 'Import Accounts',
  assistant: 'Login Assistant',
  backup: 'Backup & Restore',
  settings: 'Settings',
  about: 'About',
}

export function DashboardFrame(props: DashboardHomeProps) {
  const onHome = props.view === 'home' && props.unlocked && !props.detail
  return (
    <div className="dash-stage">
      <Wallpaper />
      <div className="dash-window rim">
        <Sidebar {...props} />
        <main className="dash-main">
          <header className="toolbar">
            <div className="mr-auto min-w-0">
              <h1 className="toolbar-title truncate">{TITLES[props.view]}</h1>
              {onHome ? <Summary {...props} /> : null}
            </div>
            {onHome ? (
              <>
                <div className="w-56 max-w-full">
                  <SearchBar value={props.query} onChange={props.onQuery} id="securekey-search-dash" shortcut />
                </div>
                <FilterMenu {...props} />
                <button type="button" onClick={props.onAdd} aria-label="Add New Account" title="Add an account" className="icon-btn">
                  <Plus size={16} aria-hidden="true" />
                </button>
              </>
            ) : null}
            {props.unlocked && props.onRefresh ? <RefreshButton onRefresh={props.onRefresh} /> : null}
            {props.unlocked && props.onLock ? (
              <button type="button" onClick={props.onLock} className="btn btn-glass" title="Lock SecureKey now">
                <Lock size={13} aria-hidden="true" />
                Lock
              </button>
            ) : null}
          </header>
          <div className="dash-scroll">
            {props.view === 'assistant' ? <AssistantSwitch on={props.assistReady} onChange={props.onAssist} /> : null}
            {props.view === 'home' ? (props.detail ?? <HomeBody {...props} />) : props.children}
          </div>
        </main>
      </div>
    </div>
  )
}

function Summary(props: DashboardHomeProps) {
  const count = props.accounts.length
  const neverBackedUp = props.backupLabel === 'Never'
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
      <span>
        {count} {count === 1 ? 'account' : 'accounts'}
      </span>
      <span aria-hidden="true">·</span>
      <span>Locks after {props.settings.autoLockMinutes} min</span>
      <span aria-hidden="true">·</span>
      {neverBackedUp ? (
        <button type="button" className="capsule capsule-warn" onClick={() => props.onView('backup')} title="Open Backup & Restore">
          No backup yet
        </button>
      ) : (
        <span>Backed up {props.backupLabel.toLowerCase()}</span>
      )}
    </p>
  )
}

function FilterMenu(props: DashboardHomeProps) {
  return (
    <select
      aria-label="Sort accounts"
      className="field w-[8.5rem] rounded-full"
      value={props.favoritesOnly ? 'favorites' : props.categoryFilter || props.sortMode}
      onChange={(event) => {
        const value = event.target.value
        if (value === 'favorites') {
          props.onFavorites(true)
          props.onCategory('')
          return
        }
        props.onFavorites(false)
        if (value === 'manual' || value === 'name' || value === 'recent') {
          props.onSort(value)
          props.onCategory('')
          return
        }
        props.onSort('name')
        props.onCategory(value)
      }}
    >
      <option value="manual">All accounts</option>
      <option value="name">By name</option>
      <option value="recent">Recently added</option>
      <option value="favorites">Favorites</option>
      {props.categories.map((category) => (
        <option key={category} value={category}>
          {category}
        </option>
      ))}
    </select>
  )
}

function HomeBody(props: DashboardHomeProps) {
  const gridRef = useFlipList<HTMLDivElement>(props.visible.map((account) => account.id).join(','))
  return (
    <div className="space-y-3">
      {props.status ? (
        <p role="status" className="hud">
          <Check size={14} className="text-good" aria-hidden="true" />
          {props.status}
        </p>
      ) : null}
      {props.loadError ? <p role="alert" className="text-[13px] text-danger">{props.loadError}</p> : null}
      {props.visible.length === 0 ? (
        <div className="pt-8">
          <EmptyState
            title={props.accounts.length === 0 ? 'No accounts yet' : 'No matching accounts'}
            body={
              props.accounts.length === 0
                ? 'Add an account by hand, scan its QR code, or import from Google Authenticator.'
                : 'Try a different name, issuer, or group.'
            }
          />
          {props.accounts.length === 0 ? (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={props.onAdd} className="btn btn-accent">
                <Plus size={14} aria-hidden="true" /> Add account
              </button>
              <button type="button" onClick={props.onScan} className="btn btn-glass">
                <QrCode size={14} aria-hidden="true" /> Scan QR code
              </button>
              <button type="button" onClick={() => props.onView('import')} className="btn btn-glass">
                <ArrowDownToLine size={14} aria-hidden="true" /> Import
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div ref={gridRef} className="widget-grid">
          {props.visible.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              layout="dashboard"
              onOpen={props.onOpen}
              onToggleFavorite={props.onToggleFavorite}
              selected={props.selectedIds.includes(account.id)}
              onSelect={props.selecting ? props.onSelect : undefined}
              grouped={props.grouped}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function Sidebar(props: DashboardHomeProps) {
  const { view, onView, onAdd, onScan } = props
  return (
    <aside className="side">
      <div className="flex items-center gap-2.5 px-1.5 pb-1">
        <BrandMark size="sm" />
        <div className="leading-tight">
          <p className="text-[13px] font-semibold">SecureKey</p>
          <p className="text-[11px] text-muted">Authenticator</p>
        </div>
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto" aria-label="Dashboard">
        <p className="side-label">Vault</p>
        <NavButton active={view === 'home'} icon={<KeyRound size={15} />} label="Dashboard" onClick={() => onView('home')} />
        <NavButton active={view === 'import'} icon={<ArrowDownToLine size={15} />} label="Import Accounts" onClick={() => onView('import')} />
        <NavButton active={view === 'backup'} icon={<Cloud size={15} />} label="Backup & Restore" onClick={() => onView('backup')} />
        <p className="side-label">Add</p>
        <NavButton icon={<UserRoundPlus size={15} />} label="Add Account" onClick={onAdd} />
        <NavButton icon={<QrCode size={15} />} label="QR Scanner" onClick={onScan} />
        <p className="side-label">SecureKey</p>
        <NavButton active={view === 'assistant'} icon={<Zap size={15} />} label="Login Assistant" onClick={() => onView('assistant')} />
        <NavButton active={view === 'settings'} icon={<Settings size={15} />} label="Settings" onClick={() => onView('settings')} />
        <NavButton active={view === 'about'} icon={<Info size={15} />} label="About" onClick={() => onView('about')} />
      </nav>
      <div className="side-foot mt-3 px-2.5 pt-2 text-[11px] leading-4 text-muted">
        <p className="flex items-center gap-1.5 font-semibold text-text">
          <span className={props.unlocked ? 'size-[7px] rounded-full bg-good' : 'size-[7px] rounded-full bg-muted'} aria-hidden="true" />
          {props.unlocked ? 'Unlocked' : 'Locked'}
        </p>
        <p className="mt-1">Accounts are encrypted on this device. Version 1.0.0</p>
      </div>
    </aside>
  )
}

function NavButton({
  active = false,
  icon,
  label,
  onClick,
}: {
  active?: boolean
  icon: ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button type="button" aria-current={active ? 'page' : undefined} onClick={onClick} className={active ? 'nav-item is-active' : 'nav-item'}>
      {icon}
      {label}
    </button>
  )
}

function AssistantSwitch({ on, onChange }: { on: boolean; onChange: (value: boolean) => void }) {
  return (
    <section className="card mb-3 max-w-2xl">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => onChange(!on)}
        className="set-row w-full text-left"
      >
        <span>
          <span className="block text-[13px] font-semibold">Fill codes from the popup</span>
          <span className="mt-0.5 block text-xs leading-5 text-muted">
            On a verification page, the popup offers the matching account. You approve each fill, and SecureKey never submits the form.
          </span>
        </span>
        <span className={on ? 'switch is-on' : 'switch'} aria-hidden="true">
          <span />
        </span>
      </button>
    </section>
  )
}

function RefreshButton({ onRefresh }: { onRefresh: () => Promise<void> | void }) {
  const [phase, setPhase] = useState<'idle' | 'spin' | 'done'>('idle')
  return (
    <button
      type="button"
      aria-label={phase === 'done' ? 'Codes refreshed' : 'Refresh codes'}
      title="Reload accounts and codes"
      disabled={phase === 'spin'}
      onClick={() => {
        setPhase('spin')
        void Promise.resolve(onRefresh()).then(
          () => {
            setPhase('done')
            window.setTimeout(() => setPhase('idle'), 1200)
          },
          () => setPhase('idle'),
        )
      }}
      className="icon-btn"
    >
      {phase === 'done' ? <Check size={15} className="text-good" aria-hidden="true" /> : <RefreshCw size={14} className={phase === 'spin' ? 'animate-spin' : undefined} aria-hidden="true" />}
    </button>
  )
}
