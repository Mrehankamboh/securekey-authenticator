import { asBuffer, base64ToBytes, bytesToBase64, wipe } from '@/services/bytes'
import { unwrapVaultKey, wrapVaultKey } from '@/services/fingerprint-crypto'
import { sessionService } from '@/services/session.service'
import { frameAllows, openInOwnWindow } from '@/utils/popup-frame'

export const FINGERPRINT_STORAGE_KEY = 'securekey.fingerprint.v1'

export class FingerprintError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FingerprintError'
  }
}

export interface FingerprintStatus {
  supported: boolean
  enabled: boolean
}

interface FingerprintRecord {
  version: 1
  credentialId: string
  salt: string
  iv: string
  wrappedKey: string
}

const cancelled = 'Fingerprint unlock was cancelled.'
const unavailable = 'Fingerprint unlock is not available on this device.'
const enableFailed = 'Fingerprint unlock could not be turned on.'
const unlockFailed = 'Fingerprint unlock could not open the vault. Use your master password.'
const notEnabled = 'Fingerprint unlock is not turned on.'
const ownWindow = 'This site blocks fingerprint inside the page, so SecureKey opened in its own window.'
const blockedHere = 'Fingerprint cannot run inside this page. Use your master password.'

// Inside a web page the frame gets WebAuthn from the toolbar code, but a site can
// still switch it off for everything it holds. SecureKey's own window always has it.
async function needOwnWindow(feature: 'publickey-credentials-get' | 'publickey-credentials-create') {
  if (frameAllows(feature)) return
  // Say the window opened only when the background worker confirms it did.
  throw new FingerprintError((await openInOwnWindow()) ? ownWindow : blockedHere)
}

export const fingerprintService = {
  async status(): Promise<FingerprintStatus> {
    const supported = await platformAvailable()
    const enabled = (await readRecord()) !== null
    return { supported, enabled }
  },

  /** True when a fingerprint record is saved. Does not ask the device. */
  async isEnabled(): Promise<boolean> {
    return (await readRecord()) !== null
  },

  async canUnlock(): Promise<boolean> {
    const status = await fingerprintService.status()
    return status.supported && status.enabled
  },

  async enable(): Promise<void> {
    if (!(await platformAvailable())) throw new FingerprintError(unavailable)
    await needOwnWindow('publickey-credentials-create')
    const rawKey = await sessionService.copyRawKey()
    if (!rawKey) throw new FingerprintError('Unlock SecureKey with your master password first.')
    let deviceSecret: Uint8Array | null = null
    try {
      const enrolled = await enroll()
      deviceSecret = enrolled.secret
      const wrapped = await wrapVaultKey(rawKey, deviceSecret)
      const opened = await unwrapVaultKey(wrapped, deviceSecret)
      const matches = equalBytes(opened, rawKey)
      wipe(opened)
      if (!matches) throw new FingerprintError(enableFailed)
      const record: FingerprintRecord = {
        version: 1,
        credentialId: bytesToBase64(enrolled.credentialId),
        salt: bytesToBase64(enrolled.salt),
        iv: bytesToBase64(wrapped.iv),
        wrappedKey: bytesToBase64(wrapped.ciphertext),
      }
      await writeRecord(record)
    } catch (error) {
      if (error instanceof FingerprintError) throw error
      throw new FingerprintError(publicWebAuthnMessage(error, enableFailed))
    } finally {
      wipe(rawKey)
      if (deviceSecret) wipe(deviceSecret)
    }
  },

  async disable(): Promise<void> {
    await removeRecord()
  },

  async revealKey(): Promise<Uint8Array> {
    const record = await readRecord()
    if (!record) throw new FingerprintError(notEnabled)
    if (!(await platformAvailable())) throw new FingerprintError(unavailable)
    await needOwnWindow('publickey-credentials-get')
    let deviceSecret: Uint8Array | null = null
    try {
      deviceSecret = await authenticate(record)
      return await unwrapVaultKey(
        { iv: base64ToBytes(record.iv), ciphertext: base64ToBytes(record.wrappedKey) },
        deviceSecret,
      )
    } catch (error) {
      if (error instanceof FingerprintError) throw error
      throw new FingerprintError(publicWebAuthnMessage(error, unlockFailed))
    } finally {
      if (deviceSecret) wipe(deviceSecret)
    }
  },
}

async function platformAvailable(): Promise<boolean> {
  const credentials = globalThis.PublicKeyCredential
  const api = globalThis.navigator?.credentials
  if (!credentials || !api?.create || !api.get) return false
  if (!credentials.isUserVerifyingPlatformAuthenticatorAvailable) return false
  try {
    return await credentials.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch {
    return false
  }
}

async function enroll(): Promise<{ credentialId: Uint8Array; salt: Uint8Array; secret: Uint8Array }> {
  const api = globalThis.navigator.credentials
  const salt = crypto.getRandomValues(new Uint8Array(32))
  // A discoverable passkey makes Chrome ask where to save it. This stays a
  // device check so Windows can show the fingerprint sensor.
  const created = await api.create({
    publicKey: {
      rp: { name: 'SecureKey Authenticator', id: relyingPartyId() },
      user: {
        id: asBuffer(crypto.getRandomValues(new Uint8Array(16))),
        name: 'SecureKey',
        displayName: 'SecureKey',
      },
      challenge: asBuffer(crypto.getRandomValues(new Uint8Array(32))),
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'discouraged',
        requireResidentKey: false,
        userVerification: 'required',
      },
      attestation: 'none',
      timeout: 60_000,
      extensions: {
        prf: { eval: { first: asBuffer(salt) } },
      },
    },
  })
  if (!created || created.type !== 'public-key') throw new FingerprintError(cancelled)
  const credential = created as PublicKeyCredential
  const secret = prfSecret(credential)
  if (!secret) throw new FingerprintError(unavailable)
  return { credentialId: new Uint8Array(credential.rawId), salt, secret }
}

async function authenticate(record: FingerprintRecord): Promise<Uint8Array> {
  const api = globalThis.navigator.credentials
  const credentialId = base64ToBytes(record.credentialId)
  const salt = base64ToBytes(record.salt)
  const assertion = await api.get({
    publicKey: {
      challenge: asBuffer(crypto.getRandomValues(new Uint8Array(32))),
      rpId: relyingPartyId(),
      allowCredentials: [{ type: 'public-key', id: asBuffer(credentialId), transports: ['internal'] }],
      userVerification: 'required',
      timeout: 60_000,
      extensions: {
        prf: { eval: { first: asBuffer(salt) } },
      },
    },
  })
  if (!assertion || assertion.type !== 'public-key') throw new FingerprintError(cancelled)
  const secret = prfSecret(assertion as PublicKeyCredential)
  if (!secret) throw new FingerprintError(unlockFailed)
  return secret
}

function prfSecret(credential: PublicKeyCredential): Uint8Array | null {
  const results = credential.getClientExtensionResults() as AuthenticationExtensionsClientOutputs & {
    prf?: { results?: { first?: BufferSource } }
  }
  const first = results.prf?.results?.first
  if (!first) return null
  const bytes = copyBytes(first)
  if (bytes.byteLength !== 32) {
    wipe(bytes)
    return null
  }
  return bytes
}

function copyBytes(value: BufferSource): Uint8Array {
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  const copy = new Uint8Array(value.byteLength)
  copy.set(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))
  return copy
}

function relyingPartyId(): string {
  const extensionId = globalThis.chrome?.runtime?.id
  if (globalThis.location?.protocol === 'chrome-extension:' && extensionId) return extensionId
  const host = globalThis.location?.hostname
  if (!host) throw new FingerprintError(unavailable)
  return host
}

function publicWebAuthnMessage(error: unknown, fallback: string): string {
  if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'AbortError')) return cancelled
  if (error instanceof Error && error.message === 'The fingerprint unlock could not be read.') return fallback
  return fallback
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false
  let diff = 0
  for (let index = 0; index < left.byteLength; index += 1) diff |= left[index] ^ right[index]
  return diff === 0
}

function chromeLocal(): chrome.storage.LocalStorageArea | null {
  const api = globalThis.chrome
  if (!api?.storage?.local) return null
  return api.storage.local
}

async function readRecord(): Promise<FingerprintRecord | null> {
  const local = chromeLocal()
  const value = local
    ? (await local.get(FINGERPRINT_STORAGE_KEY))[FINGERPRINT_STORAGE_KEY]
    : readLocalStorage()
  return parseRecord(value)
}

async function writeRecord(record: FingerprintRecord): Promise<void> {
  const local = chromeLocal()
  if (local) {
    await local.set({ [FINGERPRINT_STORAGE_KEY]: record })
    return
  }
  if (typeof localStorage !== 'undefined') localStorage.setItem(FINGERPRINT_STORAGE_KEY, JSON.stringify(record))
}

async function removeRecord(): Promise<void> {
  const local = chromeLocal()
  if (local) {
    await local.remove(FINGERPRINT_STORAGE_KEY)
    return
  }
  if (typeof localStorage !== 'undefined') localStorage.removeItem(FINGERPRINT_STORAGE_KEY)
}

function readLocalStorage(): unknown {
  if (typeof localStorage === 'undefined') return null
  const raw = localStorage.getItem(FINGERPRINT_STORAGE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

function parseRecord(value: unknown): FingerprintRecord | null {
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  if (record.version !== 1) return null
  if (!isBase64(record.credentialId) || !isBase64(record.salt) || !isBase64(record.iv) || !isBase64(record.wrappedKey)) {
    return null
  }
  return {
    version: 1,
    credentialId: record.credentialId,
    salt: record.salt,
    iv: record.iv,
    wrappedKey: record.wrappedKey,
  }
}

function isBase64(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length < 4096
}
