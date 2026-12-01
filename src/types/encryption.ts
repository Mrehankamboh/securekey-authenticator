export const ENCRYPTION_VERSION = 1 as const

/**
 * Metadata stored beside ciphertext so a later phase can rotate the format.
 * Iterations are fixed in crypto-params.ts after a device check.
 */
export interface KdfMetadata {
  version: typeof ENCRYPTION_VERSION
  kdf: 'PBKDF2'
  hash: 'SHA-256'
  iterations: number
  salt: Uint8Array
}

export interface EncryptedVault {
  metadata: KdfMetadata
  iv: Uint8Array
  ciphertext: Uint8Array
}
