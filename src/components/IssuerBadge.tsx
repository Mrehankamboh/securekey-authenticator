const PALETTES = [
  ['#10281f', '#3ee0b0'],
  ['#15233d', '#8eb0ff'],
  ['#332616', '#e4c27a'],
  ['#2a1730', '#d7a0ff'],
]

export function IssuerBadge({ issuer }: { issuer: string }) {
  let total = 0
  for (const char of issuer) total += char.charCodeAt(0)
  const [from, to] = PALETTES[total % PALETTES.length] ?? PALETTES[0]
  const letter = issuer.trim().charAt(0).toUpperCase() || '?'

  return (
    <span
      className="grid size-11 shrink-0 place-items-center rounded-2xl text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
      style={{ background: `linear-gradient(145deg, ${from}, ${to})` }}
      aria-hidden="true"
    >
      {letter}
    </span>
  )
}
