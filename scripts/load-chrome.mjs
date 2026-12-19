import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const manifestPath = join(dist, 'manifest.json')

function findChrome() {
  const candidates = [
    join(process.env.ProgramFiles || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(process.env['ProgramFiles(x86)'] || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ]
  return candidates.find((candidate) => candidate && existsSync(candidate)) || null
}

function normalize(path) {
  return resolve(path).replace(/\//g, '\\').toLowerCase()
}

function readLoadedExtension() {
  const prefsPath = join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'User Data', 'Default', 'Secure Preferences')
  if (!existsSync(prefsPath)) return null
  const data = JSON.parse(readFileSync(prefsPath, 'utf8'))
  const settings = data.extensions?.settings || {}
  const wanted = normalize(dist)
  for (const info of Object.values(settings)) {
    if (!info || typeof info !== 'object' || !info.path) continue
    if (normalize(info.path) !== wanted) continue
    const disabled = Array.isArray(info.disable_reasons) && info.disable_reasons.length > 0
    return { disabled, developerMode: Boolean(data.extensions?.ui?.developer_mode) }
  }
  return null
}

function openChrome(chromePath, url) {
  spawn(chromePath, [url], { detached: true, stdio: 'ignore' }).unref()
}

function openFolder(folder) {
  spawn('explorer.exe', [folder], { detached: true, stdio: 'ignore' }).unref()
}

if (!existsSync(manifestPath)) {
  console.error('dist/manifest.json is missing. Run npm run build, then load the dist folder.')
  process.exit(1)
}

const chromePath = findChrome()
if (!chromePath) {
  console.error('Google Chrome was not found.')
  process.exit(1)
}

const loaded = readLoadedExtension()
openChrome(chromePath, 'chrome://extensions')

if (loaded && !loaded.disabled) {
  console.log('SecureKey is already loaded in Chrome from the dist folder.')
  console.log('Leave it loaded. After a later build, use the reload icon on the SecureKey card. Do not remove it.')
  process.exit(0)
}

if (loaded?.disabled) {
  console.log('SecureKey is loaded from the dist folder, but Chrome has it turned off.')
  console.log('On chrome://extensions, turn the SecureKey card back on. Do not remove it.')
  process.exit(0)
}

openFolder(dist)
console.log('Chrome cannot load an extension from a website or from a zip.')
console.log('On chrome://extensions, turn on Developer mode, choose Load unpacked, and select this folder:')
console.log(dist)
console.log('Do not select the project root.')
