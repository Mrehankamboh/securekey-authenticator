export type OtpLayout = 'single' | 'split' | 'none'

export interface FieldHint {
  type: string
  name: string
  id: string
  autocomplete: string
  placeholder: string
  ariaLabel: string
  inputMode: string
  maxLength: number
  hidden: boolean
  disabled: boolean
  label: string
  extra: string
}

export interface OtpDetection {
  layout: OtpLayout
  fieldCount: number
  indexes: number[]
}

const TEXT_TYPES = new Set(['', 'text', 'tel', 'number', 'password'])
const OTP_HINT =
  /(otp|totp|2fa|mfa|one[-_ ]?time|authenticator|verification[-_ ]?code|security[-_ ]?code|login[-_ ]?code|verify the code|authentication code)/i
const CARD_HINT = /(cc-|cardnumber|card-number|credit[-_ ]?card)/i

export function isOtpCandidate(field: FieldHint): boolean {
  if (field.hidden || field.disabled) return false
  const type = field.type.toLowerCase()
  if (!TEXT_TYPES.has(type)) return false
  const blob = haystack(field)
  if (CARD_HINT.test(blob) && !OTP_HINT.test(blob)) return false
  if (field.autocomplete.toLowerCase() === 'one-time-code') return true
  return OTP_HINT.test(blob)
}

export function classifyOtpFields(fields: FieldHint[]): OtpDetection {
  const marked = fields
    .map((field, index) => ({ field, index }))
    .filter(({ field }) => isOtpCandidate(field))

  const splitMarked = marked.filter(({ field }) => field.maxLength === 1)
  if (splitMarked.length >= 4 && splitMarked.length <= 8 && splitMarked.length === marked.length) {
    return { layout: 'split', fieldCount: splitMarked.length, indexes: splitMarked.map((item) => item.index) }
  }

  const numericBoxes = fields
    .map((field, index) => ({ field, index }))
    .filter(({ field }) => isDigitBox(field))
  const groupText = numericBoxes.map(({ field }) => field.label).join(' ')
  if (
    numericBoxes.length >= 4 &&
    numericBoxes.length <= 8 &&
    (OTP_HINT.test(groupText) || numericBoxes.every(({ field }) => field.inputMode === 'numeric' || field.type === 'tel'))
  ) {
    return { layout: 'split', fieldCount: numericBoxes.length, indexes: numericBoxes.map((item) => item.index) }
  }

  const single =
    marked.find(({ field }) => field.autocomplete.toLowerCase() === 'one-time-code') ??
    marked.find(({ field }) => field.maxLength >= 6 && field.maxLength <= 8) ??
    marked[0]
  if (single) return { layout: 'single', fieldCount: 1, indexes: [single.index] }
  return { layout: 'none', fieldCount: 0, indexes: [] }
}

export function digitsForFields(layout: OtpLayout, fieldCount: number, code: string): string[] | null {
  if (!/^\d{6,8}$/.test(code)) return null
  if (layout === 'single' && fieldCount === 1) return [code]
  if (layout === 'split' && fieldCount === code.length) return code.split('')
  return null
}

function isDigitBox(field: FieldHint): boolean {
  if (field.hidden || field.disabled || field.maxLength !== 1) return false
  const type = field.type.toLowerCase()
  if (!TEXT_TYPES.has(type) || type === 'password') return false
  const blob = haystack(field)
  if (CARD_HINT.test(blob)) return false
  return field.inputMode === 'numeric' || type === 'tel' || type === 'number' || OTP_HINT.test(blob)
}

function haystack(field: FieldHint): string {
  return [field.name, field.id, field.autocomplete, field.placeholder, field.ariaLabel, field.label, field.extra].join(' ')
}
