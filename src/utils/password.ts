export interface PasswordCheck {
  ok: boolean
  label: 'Too short' | 'Weak' | 'Fair' | 'Strong'
  message?: string
}

export function checkPassword(password: string): PasswordCheck {
  if (password.length < 10) {
    return { ok: false, label: 'Too short', message: 'Use at least 10 characters.' }
  }

  let classes = 0
  if (/[a-z]/.test(password)) classes += 1
  if (/[A-Z]/.test(password)) classes += 1
  if (/[0-9]/.test(password)) classes += 1
  if (/[^A-Za-z0-9]/.test(password)) classes += 1

  if (classes < 2) {
    return {
      ok: false,
      label: 'Weak',
      message: 'Mix at least two kinds of characters, such as letters and numbers.',
    }
  }

  if (password.length >= 14 && classes >= 3) return { ok: true, label: 'Strong' }
  return { ok: true, label: 'Fair' }
}
