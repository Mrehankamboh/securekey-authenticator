import { KeyRound } from 'lucide-react'

interface EmptyStateProps {
  title: string
  body: string
}

export function EmptyState({ title, body }: EmptyStateProps) {
  return (
    <div className="card mx-auto w-full max-w-md px-5 py-9 text-center">
      <span className="mx-auto grid size-11 place-items-center rounded-[12px] bg-accent/14 text-accent">
        <KeyRound size={19} aria-hidden="true" />
      </span>
      <p className="mt-3 text-[15px] font-semibold tracking-tight">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-[13px] leading-5 text-muted">{body}</p>
    </div>
  )
}
