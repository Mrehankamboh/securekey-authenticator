import { useLayoutEffect, useRef } from 'react'
import { slideFrom } from '@/utils/motion'

/**
 * When items of a list change place (reorder, search, remove), each one glides
 * from its old spot instead of jumping. Children opt in with data-flip="<id>".
 * Positions are read with offsetLeft/offsetTop, so scrolling never counts as a move.
 */
export function useFlipList<T extends HTMLElement>(order: string) {
  const ref = useRef<T | null>(null)
  const last = useRef(new Map<string, { x: number; y: number }>())

  useLayoutEffect(() => {
    const host = ref.current
    if (!host) return
    const next = new Map<string, { x: number; y: number }>()
    for (const child of Array.from(host.children)) {
      if (!(child instanceof HTMLElement)) continue
      const id = child.dataset.flip
      if (!id) continue
      const now = { x: child.offsetLeft, y: child.offsetTop }
      next.set(id, now)
      const before = last.current.get(id)
      if (!before) continue
      const dx = before.x - now.x
      const dy = before.y - now.y
      if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) slideFrom(child, dx, dy)
    }
    last.current = next
  }, [order])

  return ref
}
