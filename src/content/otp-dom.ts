import { classifyOtpFields, digitsForFields } from '@/services/otp-detect'
import type { FieldHint, OtpDetection } from '@/services/otp-detect'

export function detectOtp(root: ParentNode): OtpDetection {
  return classifyOtpFields(collectInputs(root).map(hintFrom))
}

export function fillOtp(root: ParentNode, code: string): { ok: true } | { ok: false; reason: string } {
  const inputs = collectInputs(root)
  const detection = classifyOtpFields(inputs.map(hintFrom))
  const digits = digitsForFields(detection.layout, detection.fieldCount, code)
  if (!digits) return { ok: false, reason: 'The code does not fit this form.' }

  const targets = detection.indexes.map((index) => inputs[index]).filter((input) => input instanceof HTMLInputElement)
  if (targets.length !== digits.length) return { ok: false, reason: 'No verification field was found.' }

  targets.forEach((input, index) => {
    const digit = digits[index]
    if (digit !== undefined) writeInput(input, digit)
  })
  targets[0]?.focus()
  return { ok: true }
}

function collectInputs(root: ParentNode): HTMLInputElement[] {
  const found: HTMLInputElement[] = []
  const seen = new Set<HTMLInputElement>()
  walk(root, found, seen, 0)
  return found
}

function walk(root: ParentNode, found: HTMLInputElement[], seen: Set<HTMLInputElement>, depth: number) {
  if (depth > 6) return
  root.querySelectorAll('input').forEach((node) => {
    if (node instanceof HTMLInputElement && !seen.has(node)) {
      seen.add(node)
      found.push(node)
    }
  })
  if (detectOtpFrom(found).layout !== 'none') return
  root.querySelectorAll('*').forEach((node) => {
    if (node instanceof HTMLElement && node.shadowRoot) walk(node.shadowRoot, found, seen, depth + 1)
  })
}

function detectOtpFrom(inputs: HTMLInputElement[]): OtpDetection {
  return classifyOtpFields(inputs.map(hintFrom))
}

function hintFrom(input: HTMLInputElement): FieldHint {
  try {
    return readHint(input)
  } catch {
    return {
      type: input.type || 'text',
      name: input.name || '',
      id: input.id || '',
      autocomplete: '',
      placeholder: '',
      ariaLabel: '',
      inputMode: '',
      maxLength: 0,
      hidden: true,
      disabled: true,
      label: '',
      extra: '',
    }
  }
}

function readHint(input: HTMLInputElement): FieldHint {
  const group = input.closest('[role="group"], fieldset, form')
  const legend = group?.querySelector('legend')?.textContent ?? ''
  const groupLabel = group?.getAttribute('aria-label') ?? ''
  return {
    type: input.type || 'text',
    name: input.name || '',
    id: input.id || '',
    autocomplete: input.autocomplete || '',
    placeholder: input.placeholder || '',
    ariaLabel: input.getAttribute('aria-label') ?? '',
    inputMode: input.inputMode || input.getAttribute('inputmode') || '',
    maxLength: input.maxLength > 0 ? input.maxLength : 0,
    hidden: isHidden(input),
    disabled: input.disabled,
    label: clean(`${labelText(input)} ${legend} ${groupLabel}`),
    extra: input.getAttribute('data-testid') ?? '',
  }
}

function labelText(input: HTMLInputElement): string {
  const labels = input.labels ? Array.from(input.labels, (label) => label.textContent ?? '') : []
  const wrapping = input.closest('label')?.textContent ?? ''
  const named = (input.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => input.ownerDocument.getElementById(id)?.textContent ?? '')
  return clean([...labels, wrapping, ...named].join(' '))
}

function isHidden(input: HTMLInputElement): boolean {
  if (input.type === 'hidden' || input.getAttribute('aria-hidden') === 'true') return true
  const style = input.ownerDocument.defaultView?.getComputedStyle(input)
  if (!style) return false
  return style.display === 'none' || style.visibility === 'hidden'
}

function writeInput(input: HTMLInputElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
  descriptor?.set?.call(input, value)
  input.dispatchEvent(new InputEvent('input', { bubbles: true, data: value, inputType: 'insertText' }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}
