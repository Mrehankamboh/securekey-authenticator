const TINTS = ['#14352c', '#1c2942', '#2c2618', '#2c1e30']

export function IssuerBadge({ issuer }: { issuer: string }) {
  let total = 0
  for (const char of issuer) total += char.charCodeAt(0)
  const tint = TINTS[total % TINTS.length]
  const letter = issuer.trim().charAt(0).toUpperCase() || '?'

  return (
    <span
      className="grid size-10 shrink-0 place-items-center rounded-xl text-sm font-semibold text-text"
      style={{ backgroundColor: tint }}
      aria-hidden="true"
    >
      {letter}
    </span>
  )
}
