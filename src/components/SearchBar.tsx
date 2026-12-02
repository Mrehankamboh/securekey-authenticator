import { Search } from 'lucide-react'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  id?: string
  shortcut?: boolean
}

export function SearchBar({ value, onChange, id = 'securekey-search', shortcut = false }: SearchBarProps) {
  return (
    <label className="relative block">
      <span className="sr-only">Search accounts</span>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search accounts..."
        type="search"
        autoComplete="off"
        className="w-full rounded-2xl border border-line bg-[#0c1424] py-2.5 pr-20 pl-9 text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] outline-none placeholder:text-muted/80 focus:border-accent/70"
      />
      {shortcut ? (
        <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg border border-line bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-muted">
          Ctrl + K
        </kbd>
      ) : null}
    </label>
  )
}
