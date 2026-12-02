import { useMemo, useSyncExternalStore } from 'react'
import { TotpError, totpService } from '@/services/totp.service'
import type { TotpInput } from '@/services/totp.service'
import { getTotpRefreshGeneration, getUnixSeconds, subscribeTotpClock, subscribeTotpRefresh } from '@/hooks/totpClock'

export function useLiveTotp(input: Pick<TotpInput, 'secret' | 'algorithm' | 'digits' | 'period'>) {
  const seconds = useSyncExternalStore(subscribeTotpClock, getUnixSeconds, getUnixSeconds)
  const refreshGeneration = useSyncExternalStore(subscribeTotpRefresh, getTotpRefreshGeneration, getTotpRefreshGeneration)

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
  }, [seconds, refreshGeneration, input.secret, input.algorithm, input.digits, input.period])
}
