import {
  ArrowDownToLine,
  Cloud,
  Info,
  LayoutDashboard,
  Lock,
  Plus,
  QrCode,
  Bell,
  Check,
  ChevronDown,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Timer,
  UserRound,
  Users,
  Zap,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { AccountCard } from '@/components/AccountCard'
import { BrandMark } from '@/components/BrandMark'
import { EmptyState } from '@/components/EmptyState'
import { SearchBar } from '@/components/SearchBar'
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

export function DashboardFrame(props: DashboardHomeProps) {
  const [notesOpen, setNotesOpen] = useState(false)
  return (
    <div className="dash-stage">
      <div className="dash-window">
        <header className="relative flex items-center justify-between gap-3 border-b border-white/5 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="flex gap-1.5" aria-hidden="true">
              <span className="size-2.5 rounded-full bg-[#ff5f57]" />
              <span className="size-2.5 rounded-full bg-[#febc2e]" />
              <span className="size-2.5 rounded-full bg-[#28c840]" />
            </span>
            <BrandMark size="sm" />
            <div className="leading-tight">
              <p className="text-sm font-semibold">SecureKey</p>
              <p className="text-[11px] text-muted">Authenticator</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {props.unlocked && props.onLock ? <UnlockedMenu onLock={props.onLock} /> : null}
            {props.unlocked && props.onRefresh ? <RefreshButton onRefresh={props.onRefresh} /> : null}
            {props.unlocked ? (
              <>
                <button
                  type="button"
                  aria-label="Notifications"
                  aria-expanded={notesOpen}
                  onClick={() => setNotesOpen((open) => !open)}
                  className="grid size-8 place-items-center rounded-full border border-line text-muted hover:text-text"
                >
                  <Bell size={14} aria-hidden="true" />
                </button>
                <span className="grid size-8 place-items-center rounded-full bg-[linear-gradient(135deg,#7c5cff,#3b82f6)] text-xs font-semibold text-white" title="Rehan">
                  R
                </span>
              </>
            ) : null}
          </div>
          {props.unlocked && notesOpen ? (
            <div className="absolute top-14 right-4 z-30 w-60 rounded-2xl border border-line bg-[#121a2e] px-3 py-2.5 text-xs text-muted shadow-xl" role="status">
              No notifications. Codes keep updating while this window is open.
            </div>
          ) : null}
        </header>
        <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] overflow-hidden md:grid-cols-[220px_1fr] md:grid-rows-1">
          <Sidebar view={props.view} onView={props.onView} onAdd={props.onAdd} onScan={props.onScan} />
          <main className="scroll-pane min-h-0 min-w-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
            {props.view === 'home' ? (props.detail ?? <HomeBody {...props} />) : props.children}
          </main>
        </div>
      </div>
    </div>
  )
}

function HomeBody(props: DashboardHomeProps) {
  return (
    <div className="space-y-4">
      <section className="welcome-banner">
        <div className="relative z-10 flex items-start gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-[#123d32] text-[#34d399]">
            <ShieldCheck size={22} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Welcome Back, Rehan!</h1>
            <p className="mt-1 text-sm text-muted">Your accounts are safe and ready to use.</p>
          </div>
        </div>
      </section>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<Users size={16} />} label="Total Accounts" value={String(props.accounts.length)} tint="text-accent" />
        <Stat icon={<Shield size={16} />} label="Protected" value="100%" tint="text-[#34d399]" />
        <Stat icon={<Cloud size={16} />} label="Last Backup" value={props.backupLabel} tint="text-[#60a5fa]" />
        <Stat icon={<Timer size={16} />} label="Auto-Lock" value={`${props.settings.autoLockMinutes} min`} tint="text-[#c084fc]" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Your Accounts</h2>
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2 sm:max-w-md">
              <div className="min-w-0 flex-1">
                <SearchBar value={props.query} onChange={props.onQuery} id="securekey-search-dash" />
              </div>
              <select
                aria-label="Sort accounts"
                className="control w-[7.5rem]"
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
                <option value="manual">Sort: All</option>
                <option value="name">Name</option>
                <option value="recent">Recent</option>
                <option value="favorites">Favorites</option>
                {props.categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {props.status ? <p className="mb-2 text-xs text-accent">{props.status}</p> : null}
          {props.loadError ? <p className="mb-2 text-xs text-danger">{props.loadError}</p> : null}
          {props.visible.length === 0 ? (
            <EmptyState
              title={props.accounts.length === 0 ? 'No accounts yet' : 'No matching accounts'}
              body={
                props.accounts.length === 0
                  ? 'Add an account manually or scan an authenticator QR code.'
                  : 'Try a different name, issuer, or group.'
              }
            />
          ) : (
            <div className="grid gap-2.5">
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
        </section>
        <aside className="space-y-3">
          <h2 className="text-sm font-semibold">Quick Actions</h2>
          <button type="button" onClick={props.onAdd} className="quick-action quick-action-primary">
            <Plus size={16} aria-hidden="true" /> Add New Account
          </button>
          <button type="button" onClick={props.onScan} className="quick-action">
            <QrCode size={16} aria-hidden="true" /> Scan QR Code
          </button>
          <button type="button" onClick={() => props.onView('backup')} className="quick-action">
            <Cloud size={16} aria-hidden="true" /> Backup Accounts
          </button>
          <button type="button" onClick={() => props.onView('assistant')} className="quick-action">
            <Zap size={16} aria-hidden="true" /> Login Assistant
          </button>
          <section className="rounded-2xl border border-line bg-[#10182a] p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Advanced Security</h3>
                <p className="mt-1 text-[11px] leading-4 text-muted">Auto-fill OTP on supported websites</p>
              </div>
              <ShieldCheck size={16} className="text-[#34d399]" aria-hidden="true" />
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={props.assistReady}
              onClick={() => props.onAssist(!props.assistReady)}
              className="mt-3 flex w-full items-center justify-between gap-2 text-left"
            >
              <span className={props.assistReady ? 'switch is-on' : 'switch'} aria-hidden="true"><span /></span>
              <span className="text-xs font-semibold text-[#34d399]">Draft Ready</span>
            </button>
          </section>
          <section className="rounded-2xl border border-line bg-gradient-to-br from-[#12233f] to-[#10182a] p-3.5">
            <h3 className="text-sm font-semibold">Security Status</h3>
            <p className="mt-1 text-xs font-medium text-[#93c5fd]">Advanced Security. Complete Control.</p>
            <p className="mt-2 text-[11px] leading-4 text-muted">Your 2FA codes are securely stored only on your device.</p>
            <div className="mt-3 flex items-center justify-between">
              <ShieldCheck size={28} className="text-accent" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 rounded-full bg-[#123d32] px-2 py-1 text-[11px] font-semibold text-[#34d399]">
                <ShieldCheck size={12} aria-hidden="true" /> Local
              </span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}

function Sidebar({
  view,
  onView,
  onAdd,
  onScan,
}: {
  view: DashboardView
  onView: (view: DashboardView) => void
  onAdd: () => void
  onScan: () => void
}) {
  return (
    <aside className="flex h-full flex-col overflow-hidden border-b border-white/5 px-3 py-4 md:border-r md:border-b-0">
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto" aria-label="Dashboard">
        <NavButton active={view === 'home'} icon={<LayoutDashboard size={16} />} label="Dashboard" onClick={() => onView('home')} />
        <NavButton icon={<UserRound size={16} />} label="Add Account" onClick={onAdd} />
        <NavButton icon={<QrCode size={16} />} label="QR Scanner" onClick={onScan} />
        <NavButton active={view === 'import'} icon={<ArrowDownToLine size={16} />} label="Import Accounts" onClick={() => onView('import')} />
        <NavButton active={view === 'assistant'} icon={<Zap size={16} />} label="Login Assistant" onClick={() => onView('assistant')} />
        <NavButton active={view === 'backup'} icon={<Cloud size={16} />} label="Backup & Restore" onClick={() => onView('backup')} />
        <NavButton active={view === 'settings'} icon={<Settings size={16} />} label="Settings" onClick={() => onView('settings')} />
        <NavButton active={view === 'about'} icon={<Info size={16} />} label="About" onClick={() => onView('about')} />
      </nav>
      <div className="mt-6 rounded-2xl border border-line bg-[#10182a] px-3 py-3 md:mt-auto">
        <span className="grid size-8 place-items-center rounded-xl bg-accent/15 text-accent">
          <Shield size={16} aria-hidden="true" />
        </span>
        <p className="mt-2 text-xs leading-5 font-medium">Your data is secure and encrypted</p>
        <p className="mt-3 text-[11px] text-muted">v1.0.0</p>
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
    <button type="button" aria-current={active ? 'page' : undefined} onClick={onClick} className={active ? 'dash-nav is-active' : 'dash-nav'}>
      {icon}
      {label}
    </button>
  )
}

function Stat({ icon, label, value, tint }: { icon: ReactNode; label: string; value: string; tint: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-[#10182a] px-3 py-3">
      <span className={`grid size-9 place-items-center rounded-xl bg-white/5 ${tint}`}>{icon}</span>
      <span>
        <span className="block text-[11px] text-muted">{label}</span>
        <span className="block text-lg font-semibold tracking-tight">{value}</span>
      </span>
    </div>
  )
}

function RefreshButton({ onRefresh }: { onRefresh: () => Promise<void> | void }) {
  const [phase, setPhase] = useState<'idle' | 'spin' | 'done'>('idle')
  return (
    <button
      type="button"
      aria-label={phase === 'done' ? 'Codes refreshed' : 'Refresh codes'}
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
      className="grid size-8 place-items-center rounded-full border border-line text-muted hover:text-text disabled:opacity-70"
    >
      {phase === 'done' ? <Check size={14} className="text-[#34d399]" aria-hidden="true" /> : <RefreshCw size={14} className={phase === 'spin' ? 'animate-spin' : undefined} aria-hidden="true" />}
    </button>
  )
}

function UnlockedMenu({ onLock }: { onLock: () => void }) {
  return (
    <details className="relative">
      <summary className="status-pill cursor-pointer list-none">
        <span className="size-1.5 rounded-full bg-[#34d399]" />
        Unlocked
        <ChevronDown size={12} aria-hidden="true" />
      </summary>
      <button type="button" onClick={onLock} className="absolute right-0 z-20 mt-1 flex items-center gap-2 rounded-xl border border-line bg-[#10182a] px-3 py-2 text-xs font-semibold text-text">
        <Lock size={12} aria-hidden="true" />
        Lock
      </button>
    </details>
  )
}
