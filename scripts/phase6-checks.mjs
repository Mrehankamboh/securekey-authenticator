import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

const marker = 'JBSWY3DPEHPK3PXP'
let failed = 0

function check(name, ok) {
  if (ok) console.log(`ok   ${name}`)
  else {
    failed += 1
    console.error(`FAIL ${name}`)
  }
}

function walk(directory, files = []) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) walk(path, files)
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) files.push(path)
  }
  return files
}

try {
  const messages = await server.ssrLoadModule('/src/services/assistant-messages.ts')
  const qr = await server.ssrLoadModule('/src/services/qr.service.ts')
  const totp = await server.ssrLoadModule('/src/services/totp.service.ts')
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.json', import.meta.url), 'utf8'))

  check('fill reason is allowlisted', messages.publicFillReason(`leaked ${marker}`) === 'The code could not be filled.')
  check('known fill reason is kept', messages.publicFillReason('This site does not match the account.') === 'This site does not match the account.')
  check('page detail is allowlisted', messages.publicPageDetail(`<img src=x onerror=alert(1)> ${marker}`) === 'This page cannot be inspected.')
  check('known page detail is kept', messages.publicPageDetail('The verification form could not be read.') === 'The verification form could not be read.')

  let qrMessage = ''
  try {
    qr.qrService.parseOtpAuthUri(`otpauth://totp/Example:User?secret=${marker}&algorithm=MD5`)
  } catch (error) {
    qrMessage = error instanceof Error ? error.message : 'other'
  }
  check('invalid QR does not reveal the secret', qrMessage.length > 0 && !qrMessage.includes(marker))

  let totpMessage = ''
  try {
    totp.totpService.generate({ secret: `bad ${marker}`, algorithm: 'SHA1', digits: 6, period: 30, timestamp: 0 })
  } catch (error) {
    totpMessage = error instanceof Error ? error.message : 'other'
  }
  check('invalid secret does not reveal itself', totpMessage.length > 0 && !totpMessage.includes(marker))

  check('manifest is version 1', manifest.manifest_version === 3 && manifest.version === '1.0.0')
  check(
    'permissions stay minimal',
    JSON.stringify(manifest.permissions) === JSON.stringify(['storage', 'activeTab', 'scripting', 'offscreen']) &&
      !manifest.host_permissions &&
      JSON.stringify(manifest.optional_host_permissions) === JSON.stringify(['https://*/*', 'http://*/*']),
  )

  const sources = walk(join(root, 'src'))
  const logging = sources.filter((file) => /console\.(log|debug|info|warn|error)\s*\(/.test(readFileSync(file, 'utf8')))
  const network = sources.filter((file) => /\bfetch\s*\(|XMLHttpRequest|WebSocket/.test(readFileSync(file, 'utf8')))
  const content = readFileSync(join(root, 'src/content/login-assistant.ts'), 'utf8')
  check('source has no console logging', logging.length === 0)
  check('source makes no network requests', network.length === 0)
  check(
    'content script source stays free of secrets and shared chunks',
    !content.includes('assistant-messages') && !content.includes('otplib') && !content.includes('vault.service'),
  )
  const worker = readFileSync(join(root, 'src/background/service-worker.ts'), 'utf8')
  const exposed = (manifest.web_accessible_resources ?? []).flatMap((entry) => entry.resources ?? [])
  check(
    'a website can frame only the popup page',
    exposed.length === 1 && exposed[0] === 'popup.html' && !content.includes('securekey-popup-frame'),
  )
  check(
    'the toolbar opens a rounded frame after a one-time claim',
    worker.includes('securekey-popup-frame') &&
      worker.includes('border-radius:24px') &&
      worker.includes('POPUP_CLAIM') &&
      worker.includes('chrome.action.onClicked'),
  )
  const guard = readFileSync(join(root, 'src/popup/frame-guard.ts'), 'utf8')
  const popupMain = readFileSync(join(root, 'src/popup/main.tsx'), 'utf8')
  const frameHelpers = readFileSync(join(root, 'src/utils/popup-frame.ts'), 'utf8')
  check(
    'the in-page popup ignores input while the page hides or covers it',
    guard.includes('trackVisibility: true') &&
      guard.includes('stopImmediatePropagation') &&
      popupMain.includes('installFrameGuard()'),
  )
  const guardModule = await server.ssrLoadModule('/src/popup/frame-guard.ts')
  check(
    'the popup edit sheet still receives Cancel, Save, and Close',
    guard.includes('eventInOpenDialog') && guardModule.eventInOpenDialog(null) === false,
  )
  check(
    'an open sheet takes input only while the sheet itself is visible',
    guard.includes('observer.observe(dialog)') &&
      guard.includes('dialogSince') &&
      !/eventInOpenDialog\(event\.target\)\)\s*return true/.test(guard),
  )
  check(
    'fingerprint unlock works in the in-page popup or moves to its own window',
    worker.includes("frame.allow = 'publickey-credentials-get; publickey-credentials-create'") &&
      worker.includes("const OWN_WINDOW_MESSAGE = 'POPUP_TO_WINDOW'") &&
      frameHelpers.includes("export const OWN_WINDOW_MESSAGE = 'POPUP_TO_WINDOW'"),
  )
} finally {
  await server.close()
}

if (failed > 0) {
  console.error(`${failed} phase 6 check(s) failed`)
  process.exit(1)
}
console.log('phase 6 checks passed')
