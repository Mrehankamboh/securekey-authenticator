import { Shield } from 'lucide-react'

interface EmptyStateProps {
  title: string
  body: string
}

export function EmptyState({ title, body }: EmptyStateProps) {
  return (
    <div className="glass mx-auto w-full max-w-xl rounded-3xl px-4 py-10 text-center">
      <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-accent/12 text-accent">
        <Shield size={18} aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-semibold tracking-tight">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-muted">{body}</p>
    </div>
  )
}
