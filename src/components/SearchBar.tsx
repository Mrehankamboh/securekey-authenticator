import { Search } from 'lucide-react'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  id?: string
  shortcut?: boolean
}

const onMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

export function SearchBar({ value, onChange, id = 'securekey-search', shortcut = false }: SearchBarProps) {
  return (
    <label className="search">
      <span className="sr-only">Search accounts</span>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-[15px] -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search"
        type="search"
        autoComplete="off"
      />
      {shortcut ? (
        <kbd className="kbd pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2">{onMac ? '⌘K' : 'Ctrl K'}</kbd>
      ) : null}
    </label>
  )
}
