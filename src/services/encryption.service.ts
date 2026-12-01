import { asBuffer, wipe } from '@/services/bytes'
import { IV_BYTES, PBKDF2_ITERATIONS, SALT_BYTES } from '@/services/crypto-params'
import { ENCRYPTION_VERSION } from '@/types/encryption'
import type { EncryptedVault, KdfMetadata } from '@/types/encryption'

export class DecryptionError extends Error {
  constructor() {
    super('The vault could not be decrypted.')
    this.name = 'DecryptionError'
  }
}

export class VaultFormatError extends Error {
  constructor() {
    super('The encrypted vault is damaged.')
    this.name = 'VaultFormatError'
  }
}

export const encryptionService = {
  async encrypt(plaintext: Uint8Array, password: string): Promise<EncryptedVault> {
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
    const metadata = metadataFor(salt)
    const key = await deriveAesKey(password, metadata, false)
    return encryptWithKey(plaintext, key, metadata)
  },

  async decrypt(vault: EncryptedVault, password: string): Promise<Uint8Array> {
    assertVault(vault)
    const key = await deriveAesKey(password, vault.metadata, false)
    return decryptWithKey(vault, key)
  },

  async exportKey(password: string, metadata: KdfMetadata): Promise<Uint8Array> {
    assertMetadata(metadata)
    const key = await deriveAesKey(password, metadata, true)
    return new Uint8Array(await crypto.subtle.exportKey('raw', key))
  },

  async importKey(raw: Uint8Array): Promise<CryptoKey> {
    if (raw.byteLength !== 32) throw new VaultFormatError()
    return crypto.subtle.importKey('raw', asBuffer(raw), { name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ])
  },

  async encryptWithKey(plaintext: Uint8Array, key: CryptoKey, metadata: KdfMetadata): Promise<EncryptedVault> {
    assertMetadata(metadata)
    return encryptWithKey(plaintext, key, metadata)
  },

  async decryptWithKey(vault: EncryptedVault, key: CryptoKey): Promise<Uint8Array> {
    assertVault(vault)
    return decryptWithKey(vault, key)
  },
}

function metadataFor(salt: Uint8Array): KdfMetadata {
  return {
    version: ENCRYPTION_VERSION,
    kdf: 'PBKDF2',
    hash: 'SHA-256',
    iterations: PBKDF2_ITERATIONS,
    salt,
  }
}

async function deriveAesKey(password: string, metadata: KdfMetadata, extractable: boolean): Promise<CryptoKey> {
  const passwordBytes = new TextEncoder().encode(password)
  try {
    const baseKey = await crypto.subtle.importKey('raw', asBuffer(passwordBytes), 'PBKDF2', false, ['deriveKey'])
    return await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt: asBuffer(metadata.salt),
        iterations: metadata.iterations,
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      extractable,
      ['encrypt', 'decrypt'],
    )
  } finally {
    wipe(passwordBytes)
  }
}

async function encryptWithKey(plaintext: Uint8Array, key: CryptoKey, metadata: KdfMetadata): Promise<EncryptedVault> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: asBuffer(iv) }, key, asBuffer(plaintext)),
  )
  return { metadata, iv, ciphertext }
}

async function decryptWithKey(vault: EncryptedVault, key: CryptoKey): Promise<Uint8Array> {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: asBuffer(vault.iv) },
      key,
      asBuffer(vault.ciphertext),
    )
    return new Uint8Array(plain)
  } catch (error) {
    if (error instanceof VaultFormatError) throw error
    throw new DecryptionError()
  }
}

function assertVault(vault: EncryptedVault) {
  assertMetadata(vault.metadata)
  if (vault.iv.byteLength !== IV_BYTES || vault.ciphertext.byteLength <= 16) throw new VaultFormatError()
}

function assertMetadata(metadata: KdfMetadata) {
  if (
    metadata.version !== ENCRYPTION_VERSION ||
    metadata.kdf !== 'PBKDF2' ||
    metadata.hash !== 'SHA-256' ||
    metadata.iterations !== PBKDF2_ITERATIONS ||
    metadata.salt.byteLength !== SALT_BYTES
  ) {
    throw new VaultFormatError()
  }
}
