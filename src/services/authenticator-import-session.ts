import {
  classifyMigrationAccounts,
  MigrationParseError,
  parseMigrationUri,
} from '@/services/google-migration'
import type { ClassifiedMigrationAccount, MigrationAccount } from '@/services/google-migration'

const MAX_BATCH_SIZE = 20

export type AuthenticatorImportStatus = 'idle' | 'collecting' | 'complete' | 'cancelled'

export interface AuthenticatorImportSession {
  status: AuthenticatorImportStatus
  batchId: number | null
  expectedCount: number
  receivedCount: number
  receivedIndexes: number[]
  missingIndexes: number[]
  accounts: MigrationAccount[]
  classified: ClassifiedMigrationAccount[]
  error: string
  payloadsCleared: boolean
}

interface ImportPiece {
  index: number
  accounts: MigrationAccount[]
}

export function createAuthenticatorImportSession() {
  let status: AuthenticatorImportStatus = 'idle'
  let batchId: number | null = null
  let expectedCount = 0
  let pieces: ImportPiece[] = []
  let received: number[] = []
  let accounts: MigrationAccount[] = []
  let classified: ClassifiedMigrationAccount[] = []
  let error = ''

  function missingIndexes(): number[] {
    if (expectedCount < 1) return []
    const have = new Set(received)
    const missing: number[] = []
    for (let index = 0; index < expectedCount; index += 1) {
      if (!have.has(index)) missing.push(index)
    }
    return missing
  }

  function snapshot(): AuthenticatorImportSession {
    return {
      status,
      batchId,
      expectedCount,
      receivedCount: received.length,
      receivedIndexes: [...received].sort((left, right) => left - right),
      missingIndexes: missingIndexes(),
      accounts,
      classified,
      error,
      payloadsCleared: pieces.length === 0,
    }
  }

  function scrub(list: MigrationAccount[]) {
    for (const account of list) {
      if (account.status === 'ready') account.secret = ''
    }
  }

  function dropPieces() {
    for (const piece of pieces) scrub(piece.accounts)
    pieces = []
  }

  function reset() {
    dropPieces()
    scrub(accounts)
    accounts = []
    classified = []
    received = []
    batchId = null
    expectedCount = 0
    error = ''
    status = 'idle'
  }

  function finishIfComplete() {
    if (missingIndexes().length > 0) {
      status = 'collecting'
      return
    }
    const ordered = [...pieces].sort((left, right) => left.index - right.index)
    accounts = ordered.flatMap((piece) => piece.accounts)
    classified = classifyMigrationAccounts(accounts, [])
    pieces = []
    status = 'complete'
  }

  return {
    snapshot,
    add(uri: string): AuthenticatorImportSession {
      error = ''
      if (status === 'complete' || status === 'cancelled') {
        error = 'Start a new import before scanning another code.'
        return snapshot()
      }

      let parsed: ReturnType<typeof parseMigrationUri>
      try {
        parsed = parseMigrationUri(uri)
      } catch (caught) {
        error = caught instanceof MigrationParseError ? caught.message : 'This migration code is damaged.'
        return snapshot()
      }

      const batch = parsed.batch
      if (batch.metadataMissing || batch.batchSize < 1 || batch.batchSize > MAX_BATCH_SIZE) {
        error = 'This export does not say how many QR codes it contains.'
        return snapshot()
      }
      if (!Number.isInteger(batch.batchIndex) || batch.batchIndex < 0 || batch.batchIndex >= batch.batchSize) {
        error = 'This QR code has an invalid position in the export.'
        return snapshot()
      }

      if (status === 'idle') {
        status = 'collecting'
        batchId = batch.batchId
        expectedCount = batch.batchSize
      } else if (batch.batchId !== batchId || batch.batchSize !== expectedCount) {
        error = 'This QR code is from a different export.'
        return snapshot()
      }

      if (pieces.some((piece) => piece.index === batch.batchIndex)) {
        error = 'This QR code was already added.'
        return snapshot()
      }

      pieces.push({ index: batch.batchIndex, accounts: parsed.accounts })
      received.push(batch.batchIndex)
      finishIfComplete()
      return snapshot()
    },
    cancel(): AuthenticatorImportSession {
      dropPieces()
      scrub(accounts)
      accounts = []
      classified = []
      received = []
      batchId = null
      expectedCount = 0
      error = ''
      status = 'cancelled'
      return snapshot()
    },
    restart(): AuthenticatorImportSession {
      reset()
      return snapshot()
    },
    clear(): AuthenticatorImportSession {
      reset()
      return snapshot()
    },
  }
}
