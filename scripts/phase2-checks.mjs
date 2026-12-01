import { createRequire } from 'node:module'
import { createServer } from 'vite'
import { base32 } from '@otplib/plugin-base32-scure'

const require = createRequire(import.meta.url)
const QRCode = require('qrcode')

const encoder = new TextEncoder()
const rfc = {
  sha1: encoder.encode('12345678901234567890'),
  sha256: encoder.encode('12345678901234567890123456789012'),
  sha512: encoder.encode('1234567890123456789012345678901234567890123456789012345678901234'),
}
const expected = {
  SHA1: ['94287082', '07081804', '14050471', '89005924', '69279037', '65353130'],
  SHA256: ['46119246', '68084774', '67062674', '91819424', '90698825', '77737706'],
  SHA512: ['90693936', '25091201', '99943326', '93441116', '38618901', '47863826'],
}
const times = [59, 1111111109, 1111111111, 1234567890, 2000000000, 20000000000]

const memory = new Map()
globalThis.localStorage = {
  getItem(key) {
    return memory.has(key) ? memory.get(key) : null
  },
  setItem(key, value) {
    memory.set(key, String(value))
  },
  removeItem(key) {
    memory.delete(key)
  },
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

const failures = []

function paintQr(text) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const count = qr.modules.size
  const quiet = 4
  const scale = 6
  const dim = (count + quiet * 2) * scale
  const data = new Uint8ClampedArray(dim * dim * 4)
  data.fill(255)
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!qr.modules.get(row, col)) continue
      for (let y = 0; y < scale; y += 1) {
        for (let x = 0; x < scale; x += 1) {
          const px = (col + quiet) * scale + x
          const py = (row + quiet) * scale + y
          const index = (py * dim + px) * 4
          data[index] = 0
          data[index + 1] = 0
          data[index + 2] = 0
        }
      }
    }
  }
  return { data, dim }
}

function check(name, condition) {
  if (condition) {
    console.log(`ok  ${name}`)
    return
  }
  failures.push(name)
  console.error(`FAIL ${name}`)
}

try {
  const totp = await server.ssrLoadModule('/src/services/totp.service.ts')
  const qr = await server.ssrLoadModule('/src/services/qr.service.ts')
  const vault = await server.ssrLoadModule('/src/services/storage.service.ts')
  const dev = await server.ssrLoadModule('/src/services/dev-account.storage.ts')
  const clock = await server.ssrLoadModule('/src/hooks/useCountdown.ts')
  const validation = await server.ssrLoadModule('/src/utils/validation.ts')
  const decoder = await server.ssrLoadModule('/src/services/qr-decode.ts')

  for (const algorithm of ['SHA1', 'SHA256', 'SHA512']) {
    const secret = base32.encode(rfc[algorithm.toLowerCase()], { padding: false })
    times.forEach((epoch, index) => {
      const code = totp.totpService.generate({
        secret,
        algorithm,
        digits: 8,
        period: 30,
        timestamp: epoch * 1000,
      })
      check(`${algorithm} epoch ${epoch}`, code === expected[algorithm][index])
    })
  }

  const sha1 = base32.encode(rfc.sha1, { padding: false })
  const eight = totp.totpService.generate({
    secret: sha1,
    algorithm: 'SHA1',
    digits: 8,
    period: 30,
    timestamp: 59_000,
  })
  const six = totp.totpService.generate({
    secret: sha1,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    timestamp: 59_000,
  })
  check('6 digits are the RFC value modulo 10^6', six === String(Number(eight) % 1_000_000).padStart(6, '0'))

  const at = (epoch, period) =>
    totp.totpService.generate({
      secret: sha1,
      algorithm: 'SHA1',
      digits: 8,
      period,
      timestamp: epoch * 1000,
    })
  check('same step keeps the code', at(30, 30) === at(59, 30))
  check('previous step changes the code', at(29, 30) !== at(59, 30))
  check('next step changes the code', at(60, 30) !== at(59, 30))
  check('60 second period is distinct', at(59, 60) !== at(59, 30))

  const badSecret = 'NOT-A-SECRET'
  let hidden = false
  try {
    totp.totpService.generate({ secret: badSecret, digits: 6, period: 30 })
  } catch (error) {
    hidden = error instanceof Error && !error.message.includes(badSecret)
  }
  check('invalid secret is rejected without echoing it', hidden)
  check(
    'short secret is rejected',
    validation.validateSecret(validation.normalizeSecret('AAAA AAAA'), true) !== undefined,
  )
  check('spaced secret normalizes', validation.normalizeSecret('jbsw y3dp-ehpk 3pxp') === 'JBSWY3DPEHPK3PXP')

  const parsed = qr.qrService.parseOtpAuthUri(
    'otpauth://totp/GitHub:octocat%40example.com?secret=jbsw%20y3dp%20ehpk%203pxp&issuer=GitHub&algorithm=SHA256&digits=8&period=60',
  )
  check('QR account name', parsed.accountName === 'octocat@example.com')
  check('QR issuer', parsed.issuer === 'GitHub')
  check('QR secret', parsed.secret === 'JBSWY3DPEHPK3PXP')
  check('QR algorithm', parsed.algorithm === 'SHA256')
  check('QR digits', parsed.digits === 8)
  check('QR period', parsed.period === 60)

  let hotpRejected = false
  try {
    qr.qrService.parseOtpAuthUri('otpauth://hotp/GitHub:octocat?secret=JBSWY3DPEHPK3PXP')
  } catch {
    hotpRejected = true
  }
  check('HOTP QR is rejected', hotpRejected)

  const setupLink =
    'otpauth://totp/GitHub:octocat?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&algorithm=SHA1&digits=6&period=30'
  const painted = paintQr(setupLink)
  const decoded = decoder.decodeQrPixels(painted.data, painted.dim, painted.dim)
  let decodedIssuer = ''
  if (typeof decoded === 'string') {
    try {
      decodedIssuer = qr.qrService.parseOtpAuthUri(decoded).issuer
    } catch {
      decodedIssuer = ''
    }
  }
  check('QR image decodes to the account', decodedIssuer === 'GitHub' && decoded === setupLink)
  const blank = new Uint8ClampedArray(48 * 48 * 4)
  blank.fill(255)
  check('blank image has no QR', decoder.decodeQrPixels(blank, 48, 48) === null)

  check('countdown at 59s', clock.getCountdown(30, 59_000).remaining === 1)
  check('countdown rolls to a full period', clock.getCountdown(30, 60_000).remaining === 30)
  check('countdown progress matches remaining', clock.getCountdown(30, 59_000).progress === 1 / 30)

  const account = {
    id: 'acct-1',
    accountName: 'octocat@example.com',
    issuer: 'GitHub',
    username: '',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: 'JBSWY3DPEHPK3PXP',
  }
  const document = dev.serializeDevVault([account])
  check('dev vault is marked unencrypted', document.encrypted === false && document.storage === 'development-only')
  await dev.devAccountStore.save([account])
  const loaded = await dev.devAccountStore.load()
  check('dev vault round trip', loaded.length === 1 && loaded[0].issuer === 'GitHub' && loaded[0].secret === account.secret)
  check('encrypted payload is ignored', dev.readDevVault({ storage: 'production', encrypted: true, accounts: [account] }).length === 0)

  const empty = await vault.storageService.load()
  check('production vault starts empty', empty === null)

  const chromeArea = new Map()
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) {
          return { [key]: chromeArea.get(key) }
        },
        async set(items) {
          for (const [key, value] of Object.entries(items)) chromeArea.set(key, value)
        },
      },
    },
  }
  await dev.devAccountStore.save([account])
  const fromChrome = await dev.devAccountStore.load()
  check(
    'chrome storage round trip stays in the dev vault',
    fromChrome.length === 1 &&
      fromChrome[0].id === account.id &&
      chromeArea.get(dev.DEV_ACCOUNT_STORAGE_KEY)?.encrypted === false,
  )
} finally {
  await server.close()
}

if (failures.length > 0) {
  console.error(`${failures.length} failed`)
  process.exit(1)
}
console.log('phase 2 checks passed')
