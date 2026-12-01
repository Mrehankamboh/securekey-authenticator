import { useMemo, useSyncExternalStore } from 'react'
import { TotpError, totpService } from '@/services/totp.service'
import type { TotpInput } from '@/services/totp.service'
import { getUnixSeconds, subscribeTotpClock } from '@/hooks/totpClock'

export function useLiveTotp(input: Pick<TotpInput, 'secret' | 'algorithm' | 'digits' | 'period'>) {
  const seconds = useSyncExternalStore(subscribeTotpClock, getUnixSeconds, getUnixSeconds)

  return useMemo(() => {
    try {
      return {
        code: totpService.generate({
          secret: input.secret,
          algorithm: input.algorithm,
          digits: input.digits,
          period: input.period,
          timestamp: seconds * 1000,
        }),
        error: '',
      }
    } catch (error) {
      const message = error instanceof TotpError ? error.message : 'Code unavailable.'
      return { code: '', error: message }
    }
  }, [seconds, input.secret, input.algorithm, input.digits, input.period])
}
