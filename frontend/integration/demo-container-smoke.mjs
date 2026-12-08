import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { isAbsolute, join, resolve } from 'node:path'
import { getCACertificates, setDefaultCACertificates } from 'node:tls'
import { fileURLToPath } from 'node:url'

const authPort = 8080
const appPort = 18080
const issuer = 'https://auth:' + authPort + '/auth/v1'
const tlsDirectory = '/run/booking-smoke-tls'
const serverKeyStore = tlsDirectory + '/server.p12'
const accounts = {
  'lan@example.test': '00000000-0000-4000-8000-000000000001',
  'minh@example.test': '00000000-0000-4000-8000-000000000002',
}

function findDockerExecutable() {
  const configured = process.env.BOOKING_SMOKE_DOCKER
  const programFiles = process.env.ProgramW6432 ?? process.env.ProgramFiles ?? String.raw`C:\Program Files`
  const defaults = process.platform === 'win32'
    ? [join(programFiles, 'Docker', 'Docker', 'resources', 'bin', 'docker.exe')]
    : ['/usr/bin/docker', '/usr/local/bin/docker', '/opt/homebrew/bin/docker', '/snap/bin/docker']
  const executable = (configured ? [configured] : defaults)
    .find(candidate => isAbsolute(candidate) && existsSync(candidate))
  if (!executable) {
    throw new Error('Set BOOKING_SMOKE_DOCKER to the absolute path of your Docker executable.')
  }
  return executable
}

function createFixtureCertificate(docker, mount, password) {
  const setup = [
    'cd ' + tlsDirectory,
    'keytool -genkeypair -alias smoke -storetype PKCS12 -keystore server.p12' +
      ' -storepass:env FIXTURE_TLS_PASSWORD -keyalg RSA -keysize 2048 -validity 1' +
      ' -dname CN=auth -ext SAN=DNS:auth,IP:127.0.0.1 -ext EKU=serverAuth',
    'keytool -exportcert -rfc -alias smoke -keystore server.p12' +
      ' -storepass:env FIXTURE_TLS_PASSWORD -file server.crt',
    'keytool -importcert -noprompt -alias smoke -storetype PKCS12 -keystore trust.p12' +
      ' -storepass:env FIXTURE_TLS_PASSWORD -file server.crt',
    'chmod 0444 server.p12 trust.p12',
    'cat server.crt',
  ].join('\n')
  return docker(['run', '--rm', '--network=none', '--env', 'FIXTURE_TLS_PASSWORD',
    '--mount', mount, 'eclipse-temurin:25-jre-noble', 'sh', '-ec', setup],
    { env: { ...process.env, FIXTURE_TLS_PASSWORD: password } })
}

function waitFor(expect, description, read) {
  return expect.poll(async () => {
    try {
      return Boolean(await read())
    } catch {
      return false
    }
  }, { message: 'Timed out waiting for ' + description, timeout: 90_000, intervals: [1000] }).toBe(true)
}

function serveTestAuth() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'demo-smoke', alg: 'RS256', use: 'sig' }
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')

  const tls = { pfx: readFileSync(serverKeyStore), passphrase: process.env.FIXTURE_TLS_PASSWORD }
  createServer(tls, async (request, response) => {
    response.setHeader('Access-Control-Allow-Origin', '*')
    response.setHeader('Access-Control-Allow-Headers', '*')
    response.setHeader('Content-Type', 'application/json')
    if (request.method === 'OPTIONS' || request.url.startsWith('/auth/v1/logout')) {
      return response.writeHead(204).end()
    }
    if (request.url === '/auth/v1/.well-known/jwks.json') return response.end(JSON.stringify({ keys: [jwk] }))
    if (request.method !== 'POST' || !request.url.startsWith('/auth/v1/token?')) {
      return response.writeHead(404).end('{}')
    }
    let body = ''
    for await (const chunk of request) body += chunk
    const { email, password } = JSON.parse(body)
    const id = accounts[email]
    if (!id || password !== process.env.FIXTURE_PASSWORD) return response.writeHead(400).end('{}')
    const iat = Math.floor(Date.now() / 1000)
    const message = encode({ alg: jwk.alg, kid: jwk.kid }) + '.' +
      encode({ iss: issuer, sub: id, aud: 'authenticated', iat, exp: iat + 3600 })
    const signature = sign('sha256', Buffer.from(message), privateKey).toString('base64url')
    response.end(JSON.stringify({
      access_token: message + '.' + signature, token_type: 'bearer', refresh_token: 'local-refresh', expires_in: 3600,
      user: { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {},
        created_at: new Date().toISOString() },
    }))
  }).listen(authPort, '0.0.0.0')
}

async function runSmoke() {
  const { chromium, expect } = await import('@playwright/test')
  const dockerExecutable = findDockerExecutable()
  const source = fileURLToPath(import.meta.url)
  const root = fileURLToPath(new URL('../..', import.meta.url))
  const network = 'booking-smoke-' + randomUUID().slice(0, 8)
  const image = 'event-booking-demo:' + network
  const dbPassword = randomUUID()
  const guestPassword = randomUUID()
  const gatewaySecret = randomUUID()
  const tlsPassword = randomUUID()
  const tlsVolume = network + '-tls'
  const tlsMount = 'type=volume,source=' + tlsVolume + ',target=' + tlsDirectory
  const readOnlyTls = ['--mount', tlsMount + ',readonly']
  const defaultCertificates = getCACertificates()
  const containers = []
  let browser
  let app
  let migration
  let networkCreated = false
  let volumeCreated = false
  let buildSucceeded = false

  function docker(args, options = {}) {
    return execFileSync(dockerExecutable, args, { cwd: root, encoding: 'utf8', ...options })?.trim()
  }

  function start(args, environment) {
    const envArgs = Object.keys(environment).flatMap(name => ['--env', name])
    const id = docker(['run', '-d', '--network', network, ...envArgs, ...args],
      { env: { ...process.env, ...environment } })
    containers.push(id)
    return id
  }

  function sql(db, input) {
    return docker(['exec', '-i', db, 'psql', '-U', 'postgres', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1'], { input })
  }

  function published(container, port) {
    return 'https://' + docker(['port', container, port + '/tcp'])
  }

  function memoryPeak(container) {
    const bytes = docker(['exec', container, 'sh', '-c',
      'if [ -r /sys/fs/cgroup/memory.peak ]; then cat /sys/fs/cgroup/memory.peak; else cat /sys/fs/cgroup/memory/memory.max_usage_in_bytes; fi'])
    const mib = Number(bytes) / 1024 ** 2
    assert.ok(Number.isFinite(mib) && mib > 0 && mib <= 512, 'Peak container memory within 512 MiB')
    return mib.toFixed(1)
  }

  const redact = value => [dbPassword, guestPassword, gatewaySecret, tlsPassword]
    .reduce((cleaned, secret) => cleaned.replaceAll(secret, '[redacted]'), value)
  const limit = ['--memory=512m', '--memory-swap=512m']
  const settings = {
    PORT: String(appPort), BOOKING_JWT_ISSUER: issuer, BOOKING_JWT_JWKS_URI: issuer + '/.well-known/jwks.json',
    SPRING_DATASOURCE_URL: 'jdbc:postgresql://db:5432/postgres', SPRING_DATASOURCE_PASSWORD: dbPassword,
    BOOKING_MOCK_GATEWAY_SECRET: gatewaySecret,
    SERVER_SSL_KEYSTORE: serverKeyStore,
    SERVER_SSL_KEYSTORETYPE: 'PKCS12',
    SERVER_SSL_KEYSTOREPASSWORD: tlsPassword,
    JAVA_TOOL_OPTIONS: '-Xmx256m -Djavax.net.ssl.trustStore=' + tlsDirectory + '/trust.p12' +
      ' -Djavax.net.ssl.trustStorePassword=' + tlsPassword,
  }

  try {
    docker(['network', 'create', network])
    networkCreated = true
    docker(['volume', 'create', tlsVolume])
    volumeCreated = true
    const certificate = createFixtureCertificate(docker, tlsMount, tlsPassword)
    setDefaultCACertificates([...defaultCertificates, certificate])
    const auth = start(['--network-alias', 'auth', '-p', '127.0.0.1::' + authPort, ...readOnlyTls,
      '--mount', 'type=bind,source=' + source + ',target=/fixture.mjs,readonly',
      'node:24-bookworm-slim', 'node', '/fixture.mjs', '--auth'],
      { FIXTURE_PASSWORD: guestPassword, FIXTURE_TLS_PASSWORD: tlsPassword })
    const authOrigin = published(auth, authPort)
    assert.equal(new URL(authOrigin).protocol, 'https:', 'The Auth fixture must use HTTPS')
    const db = start(['--network-alias', 'db', 'postgres:17.12-alpine'], { POSTGRES_PASSWORD: dbPassword })
    await waitFor(expect, 'PostgreSQL', () => docker(['exec', db, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'],
      { stdio: ['ignore', 'pipe', 'pipe'] }).includes('accepting connections'))
    await waitFor(expect, 'Auth fixture', async () => (await fetch(authOrigin + '/auth/v1/.well-known/jwks.json')).ok)

    docker(['build', '-t', image, '--build-arg', 'VITE_SUPABASE_URL=' + authOrigin,
      '--build-arg', 'VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_local_demo_smoke',
      '--build-arg', 'VITE_ENABLE_MOCK_CHECKOUT=true', '.'], { stdio: 'inherit' })
    buildSucceeded = true
    const imageEnv = JSON.parse(docker(['image', 'inspect', '--format', '{{json .Config.Env}}', image]))
    for (const name of ['SPRING_DATASOURCE_PASSWORD', 'BOOKING_MOCK_GATEWAY_SECRET', 'SERVER_SSL_KEYSTOREPASSWORD']) {
      assert.ok(!imageEnv.some(entry => entry.startsWith(name + '=')), name + ' belongs only to the runtime')
    }
    // Migrate in an isolated process, then use an application account with no Flyway history or DDL access.
    migration = start([...limit, ...readOnlyTls, image], { ...settings, SPRING_DATASOURCE_USERNAME: 'postgres', SPRING_FLYWAY_ENABLED: 'true' })
    await waitFor(expect, 'Flyway and Spring Boot startup', () => docker(['logs', migration], { stdio: ['ignore', 'pipe', 'pipe'] }).includes('Started EventBookingApplication'))
    assert.equal(sql(db, 'SELECT max(version) FROM booking_app.flyway_schema_history WHERE success'), '4')
    docker(['stop', migration])
    sql(db, [
      "CREATE ROLE demo_runtime LOGIN PASSWORD '" + dbPassword + "';",
      'GRANT USAGE ON SCHEMA booking_app TO demo_runtime;',
      'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA booking_app TO demo_runtime;',
      'REVOKE ALL ON booking_app.flyway_schema_history FROM demo_runtime;',
    ].join('\n'))
    const seed = readFileSync(resolve(root, 'backend/src/test/resources/fixtures/seat-selection-demo.sql'))
    sql(db, seed)
    const event = sql(db, 'SELECT name FROM booking_app.events')
    const boot = Date.now()
    app = start([...limit, ...readOnlyTls, '-p', '127.0.0.1::' + appPort, image], { ...settings, SPRING_DATASOURCE_USERNAME: 'demo_runtime' })
    const origin = published(app, appPort)
    await waitFor(expect, 'packaged web readiness', async () => (await fetch(origin + '/healthz')).status === 200)
    assert.equal(docker(['inspect', '--format', '{{.HostConfig.Memory}}', app]), '536870912')
    const bootPeak = memoryPeak(app)
    console.log('Demo boot: ' + ((Date.now() - boot) / 1000).toFixed(1) + ' s, peak ' + bootPeak + ' MiB / 512 MiB')
    assert.deepEqual(await (await fetch(origin + '/healthz')).json(), { status: 'UP' })
    const entry = await fetch(origin)
    assert.equal(entry.status, 200)
    const html = await entry.text()
    const script = /src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1]
    assert.ok(script, 'Frontend asset bundled into the JAR')
    const asset = await fetch(origin + script)
    assert.equal(asset.status, 200)
    const js = await asset.text()
    assert.ok(js.includes('sb_publishable_local_demo_smoke'))
    assert.ok(redact(js) === js, 'A frontend asset must only contain public configuration')
    assert.equal((await fetch(origin + '/api/v1/events')).status, 401)
    assert.equal((await fetch(origin + '/api/v1/payment-gateway/results', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    })).status, 404)
    docker(['exec', app, 'test', '-r', '/app/certs/supabase-root-2021.crt'])

    browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined })
    const fixtureOrigins = new Set([origin, authOrigin])
    const users = Object.keys(accounts)
    const pages = await Promise.all(users.map(async email => {
      const context = await browser.newContext({ serviceWorkers: 'block' })
      // Playwright uses Node's fixture CA for these two HTTPS origins.
      await context.route('**/*', async route => {
        if (!fixtureOrigins.has(new URL(route.request().url()).origin)) return route.abort()
        const response = await route.fetch({ maxRedirects: 0 })
        return route.fulfill({ response })
      })
      const page = await context.newPage()
      await page.goto(origin)
      await page.getByLabel('Email').fill(email)
      await page.getByLabel('Mật khẩu', {exact: true}).fill(guestPassword)
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
      await page.getByRole('button', { name: event, exact: true }).click()
      await page.getByRole('radio', { name: /19:00/ }).check()
      await page.getByRole('radio', { name: /A01/ }).check()
      return page
    }))

    const results = pages.map(page => page.waitForResponse(response =>
      response.url().endsWith('/holds') && response.request().method() === 'POST'))
    await Promise.all(pages.map(page => page.getByRole('button', { name: 'Giữ ghế', exact: true }).click()))
    const responses = await Promise.all(results)
    const statuses = responses.map(response => response.status())
    assert.deepEqual(statuses.toSorted((left, right) => left - right), [201, 409])
    const winner = statuses.indexOf(201)
    const order = await responses[winner].json()
    assert.equal((await responses[1 - winner].json()).code, 'SEAT_HELD')
    await expect(pages[1 - winner].getByRole('alert')).toContainText('A01')
    assert.match(order.bookingId, /^[a-f0-9-]{36}$/)
    await pages[winner].getByRole('button', { name: 'Thanh toán mô phỏng', exact: true }).click()
    await expect(pages[winner].getByText('Đã xác nhận', { exact: true })).toBeVisible()
    await expect(pages[winner].getByText('1 vé', { exact: true })).toBeVisible()
    await pages[winner].reload()
    await expect(pages[winner].getByText('1 vé', { exact: true })).toBeVisible()
    await pages[1 - winner].goto(pages[winner].url())
    await expect(pages[1 - winner].getByText('Không tìm thấy đơn giữ ghế.', { exact: true })).toBeVisible()

    const stored = sql(db, "SELECT concat_ws('|',b.customer_id,s.status,count(t.id),count(p.reference)) " +
      'FROM booking_app.bookings b JOIN booking_app.session_seats s ON s.current_booking_id=b.id ' +
      'LEFT JOIN booking_app.tickets t ON t.booking_id=b.id ' +
      "LEFT JOIN booking_app.payment_receipts p ON p.applied_booking_id=b.id WHERE b.id='" + order.bookingId +
      "' GROUP BY b.customer_id,s.status")
    assert.equal(stored, accounts[users[winner]] + '|SOLD|1|1')
    assert.equal(sql(db, 'SELECT count(*) FROM booking_app.bookings'), '1')
    assert.equal(docker(['inspect', '--format', '{{.State.OOMKilled}}', app]), 'false')
    const steady = docker(['stats', '--no-stream', '--format', '{{.MemUsage}}', app])
    console.log('Two contexts: holds 201/409, one ticket, one receipt, other customer denied. Memory: ' +
      steady + ', peak ' + memoryPeak(app) + ' MiB / 512 MiB.')
  } catch (error) {
    for (const container of [migration, app].filter(Boolean)) {
      console.error(redact(docker(['logs', '--tail', '35', container], { stdio: ['ignore', 'pipe', 'ignore'] })))
    }
    throw error
  } finally {
    try {
      await browser?.close()
    } finally {
      setDefaultCACertificates(defaultCertificates)
      if (containers.length) docker(['rm', '-f', '-v', ...containers])
      if (networkCreated) docker(['network', 'rm', network])
      if (volumeCreated) docker(['volume', 'rm', tlsVolume])
      if (buildSucceeded) docker(['image', 'rm', image])
    }
  }
}

if (process.argv.includes('--auth')) serveTestAuth()
else await runSmoke()
