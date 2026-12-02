import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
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
    else files.push(path)
  }
  return files
}

const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'))
const content = readFileSync(join(root, 'content/login-assistant.js'), 'utf8')
const worker = readFileSync(join(root, 'background/service-worker.js'), 'utf8')
const files = walk(root)
const text = files.filter((file) => file.endsWith('.js') || file.endsWith('.html') || file.endsWith('.json')).map((file) => readFileSync(file, 'utf8')).join('\n')

check('manifest version', manifest.manifest_version === 3 && manifest.version === '1.0.0')
check('popup and dashboard exist', existsSync(join(root, 'popup.html')) && existsSync(join(root, 'dashboard.html')))
check('icons exist', [16, 32, 48, 128].every((size) => existsSync(join(root, `icons/icon${size}.png`))))
check('content script has no import', !/\bimport\b/.test(content) && !/\bexport\b/.test(content))
check('service worker stays free of the OTP library', !worker.includes('otplib') && !worker.includes('generateSync'))
check('package has no source maps', files.every((file) => !file.endsWith('.map')))
check('offscreen clipboard page exists', existsSync(join(root, 'offscreen.html')) && existsSync(join(root, 'assets/offscreen.js')))
check('manifest has a content security policy', typeof manifest.content_security_policy?.extension_pages === 'string')
check('package loads no remote logos', !text.includes('s2/favicons') && !text.includes('www.google.com'))
check('content script rechecks its host', content.includes('location.hostname'))
check('package does not contain the test secret', !text.includes('JBSWY3DPEHPK3PXP') && !text.includes('Horse-battery'))

if (failed > 0) {
  console.error(`${failed} package check(s) failed`)
  process.exit(1)
}
console.log('production package checks passed')
