import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

let failed = 0
function check(name, ok) {
  if (!ok) {
    failed += 1
    console.error(`FAIL ${name}`)
  } else {
    console.log(`ok   ${name}`)
  }
}

const field = (overrides) => ({
  type: 'text',
  name: '',
  id: '',
  autocomplete: '',
  placeholder: '',
  ariaLabel: '',
  inputMode: '',
  maxLength: 0,
  hidden: false,
  disabled: false,
  label: '',
  extra: '',
  ...overrides,
})

try {
  const sites = await server.ssrLoadModule('/src/services/site-match.ts')
  const otp = await server.ssrLoadModule('/src/services/otp-detect.ts')
  const messages = await server.ssrLoadModule('/src/services/assistant-messages.ts')
  const assistant = await server.ssrLoadModule('/src/services/assistant.client.ts')

  const github = {
    id: 'github',
    accountName: 'Work',
    issuer: 'GitHub',
    username: 'ada@example.com',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: 'JBSWY3DPEHPK3PXP',
    domains: ['github.com'],
  }
  const gist = {
    ...github,
    id: 'gist',
    accountName: 'Gist',
    domains: ['gist.github.com'],
    includeSubdomains: false,
  }
  const lab = {
    ...github,
    id: 'lab',
    issuer: 'gitlab.com',
    domains: undefined,
    includeSubdomains: true,
  }

  check('exact hostname matches', sites.hostMatches('github.com', { host: 'github.com', includeSubdomains: false }))
  check('www is a different host', !sites.hostMatches('www.github.com', { host: 'github.com', includeSubdomains: false }))
  check('subdomain needs an explicit option', !sites.hostMatches('login.github.com', { host: 'github.com', includeSubdomains: false }))
  check('configured subdomain matches', sites.hostMatches('login.github.com', { host: 'github.com', includeSubdomains: true }))
  check('lookalike host is rejected', !sites.hostMatches('github.com.evil.com', { host: 'github.com', includeSubdomains: true }))
  check('suffix host is rejected', !sites.hostMatches('notgithub.com', { host: 'github.com', includeSubdomains: true }))
  check('issuer text is not a domain', sites.rulesForAccount({ issuer: 'GitHub', domains: [] }).length === 0)
  check('issuer hostname is exact', sites.hostMatches('gitlab.com', sites.rulesForAccount(lab)[0]) && !sites.hostMatches('login.gitlab.com', sites.rulesForAccount(lab)[0]))
  const matches = sites.matchingAccounts([github, gist, lab], 'github.com')
  check('multiple accounts stay separate', matches.length === 1 && matches[0].id === 'github')
  check('another host is not guessed', sites.matchingAccounts([github], 'google.com').length === 0)

  check('email field is ignored', !otp.isOtpCandidate(field({ type: 'email', name: 'email', autocomplete: 'username' })))
  check('coupon field is ignored', !otp.isOtpCandidate(field({ name: 'coupon', placeholder: 'Code' })))
  check('otp field is detected', otp.isOtpCandidate(field({ autocomplete: 'one-time-code', name: 'otp' })))
  check(
    'github verification field is detected',
    otp.isOtpCandidate(field({ name: 'otp', placeholder: 'XXXXXX', label: 'Verify the code from the app' })),
  )
  const single = otp.classifyOtpFields([
    field({ type: 'email', name: 'email' }),
    field({ name: 'otp', autocomplete: 'one-time-code', maxLength: 6 }),
  ])
  check('single verification field', single.layout === 'single' && single.indexes.length === 1 && single.indexes[0] === 1)

  const boxes = Array.from({ length: 6 }, () => field({ maxLength: 1, inputMode: 'numeric', label: 'Verification code' }))
  check('six digit boxes are detected', otp.classifyOtpFields(boxes).layout === 'split' && otp.classifyOtpFields(boxes).fieldCount === 6)
  check('empty page has no code field', otp.classifyOtpFields([field({ name: 'search' })]).layout === 'none')
  const appeared = otp.classifyOtpFields([field({ name: 'search' }), ...boxes])
  check('a form added later is detected', appeared.layout === 'split' && appeared.fieldCount === 6)

  check('single field receives the whole code', otp.digitsForFields('single', 1, '123456')?.length === 1)
  check('split field receives one digit each', otp.digitsForFields('split', 6, '123456')?.join('') === '123456')
  check('mismatched boxes are not filled', otp.digitsForFields('split', 6, '12345678') === null)
  check('a secret is not a fill code', otp.digitsForFields('single', 1, github.secret) === null)

  const payload = assistant.fillPayload(4, '123456', github)
  check('fill request is valid', messages.isFillRequest(payload))
  check('fill request hides the secret', !JSON.stringify(payload).includes(github.secret))
  check('wildcard host is rejected', !messages.isFillRequest({ ...payload, hosts: [{ host: '*.github.com', includeSubdomains: true }] }))
  check('page message cannot request a fill', !messages.isFillRequest({ type: 'SECUREKEY_FILL', code: '123456' }))
  check('only a digit code can be filled', messages.isFillCode({ type: 'SECUREKEY_FILL', code: '123456' }) && !messages.isFillCode({ type: 'SECUREKEY_FILL', code: github.secret }))
} finally {
  await server.close()
}

if (failed > 0) {
  console.error(`${failed} login assistant check(s) failed`)
  process.exit(1)
}
console.log('phase 4 login assistant checks passed')
