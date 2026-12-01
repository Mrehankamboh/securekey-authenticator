import { asBuffer } from '@/services/bytes'
import { IV_BYTES } from '@/services/crypto-params'

export interface WrappedVaultKey {
  iv: Uint8Array
  ciphertext: Uint8Array
}

export async function wrapVaultKey(rawKey: Uint8Array, deviceSecret: Uint8Array): Promise<WrappedVaultKey> {
  assertKeyMaterial(rawKey, deviceSecret)
  const wrappingKey = await importWrappingKey(deviceSecret)
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: asBuffer(iv) }, wrappingKey, asBuffer(rawKey)),
  )
  return { iv, ciphertext }
}

export async function unwrapVaultKey(wrapped: WrappedVaultKey, deviceSecret: Uint8Array): Promise<Uint8Array> {
  if (wrapped.iv.byteLength !== IV_BYTES || wrapped.ciphertext.byteLength <= 16) {
    throw new Error('The fingerprint unlock could not be read.')
  }
  if (deviceSecret.byteLength !== 32) throw new Error('The fingerprint unlock could not be read.')
  const wrappingKey = await importWrappingKey(deviceSecret)
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: asBuffer(wrapped.iv) },
        wrappingKey,
        asBuffer(wrapped.ciphertext),
      ),
    )
  } catch {
    throw new Error('The fingerprint unlock could not be read.')
  }
}

function assertKeyMaterial(rawKey: Uint8Array, deviceSecret: Uint8Array) {
  if (rawKey.byteLength !== 32 || deviceSecret.byteLength !== 32) {
    throw new Error('The fingerprint unlock could not be read.')
  }
}

function importWrappingKey(deviceSecret: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', asBuffer(deviceSecret), { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ])
}
