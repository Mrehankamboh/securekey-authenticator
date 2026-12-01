import { Search } from 'lucide-react'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
}

export function SearchBar({ value, onChange }: SearchBarProps) {
  return (
    <label className="relative block">
      <span className="sr-only">Search accounts</span>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search accounts"
        type="search"
        autoComplete="off"
        className="w-full rounded-xl border border-line bg-panel py-2.5 pr-3 pl-9 text-sm outline-none placeholder:text-muted/70 focus:border-accent/60"
      />
    </label>
  )
}
