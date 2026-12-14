import assert from 'node:assert/strict'
import test from 'node:test'
import { statusHandler, retryHandler, updateHandler } from '../lib/ui-host.js'

function fakeResponse() {
  return {
    statusCode: 0,
    headers: null,
    body: '',
    writeHead(code, headers) {
      this.statusCode = code
      this.headers = headers ?? null
    },
    end(chunk) {
      if (typeof chunk === 'string') this.body = chunk
    },
  }
}

function fakeRequest(overrides = {}) {
  return {
    method: 'GET',
    headers: {},
    socket: { remoteAddress: '127.0.0.1' },
    ...overrides,
  }
}

test('status handler returns the pin and every group', async () => {
  const response = fakeResponse()
  await statusHandler()(fakeRequest(), response)
  assert.equal(response.statusCode, 200)
  const payload = JSON.parse(response.body)
  assert.equal(payload.ok, true)
  assert.match(payload.pin.commit, /^[0-9a-f]{40}$/)
  assert.match(payload.pin.sha256, /^[0-9a-f]{64}$/)
  assert.equal(payload.groups.length, 16)
  assert.equal(payload.install, null)
  assert.ok(payload.groups.every((group) => group.enabled === false))
})

test('status handler rejects a non-read method', async () => {
  const response = fakeResponse()
  await statusHandler()(fakeRequest({ method: 'POST' }), response)
  assert.equal(response.statusCode, 405)
  assert.equal(response.headers.allow, 'GET, HEAD')
})

test('retry handler accepts a trusted local same-origin request', async () => {
  const response = fakeResponse()
  await retryHandler()(
    fakeRequest({
      method: 'POST',
      headers: {
        host: '127.0.0.1:59844',
        origin: 'http://127.0.0.1:59844',
        'sec-fetch-site': 'same-origin',
        'x-dsh-dotnet-agent-skills': '1',
      },
    }),
    response,
  )
  assert.equal(response.statusCode, 200)
  assert.deepEqual(JSON.parse(response.body), { ok: true, retried: 0 })
})

test('retry handler rejects a request without the action header or from a remote peer', async () => {
  const missingHeader = fakeResponse()
  await retryHandler()(
    fakeRequest({ method: 'POST', headers: { host: '127.0.0.1:59844', origin: 'http://127.0.0.1:59844' } }),
    missingHeader,
  )
  assert.equal(missingHeader.statusCode, 403)

  const remotePeer = fakeResponse()
  await retryHandler()(
    fakeRequest({
      method: 'POST',
      socket: { remoteAddress: '192.168.1.20' },
      headers: {
        host: '127.0.0.1:59844',
        origin: 'http://127.0.0.1:59844',
        'x-dsh-dotnet-agent-skills': '1',
      },
    }),
    remotePeer,
  )
  assert.equal(remotePeer.statusCode, 403)
})

test('retry handler rejects a cross-site request', async () => {
  const response = fakeResponse()
  await retryHandler()(
    fakeRequest({
      method: 'POST',
      headers: {
        host: '127.0.0.1:59844',
        origin: 'https://evil.example',
        'sec-fetch-site': 'cross-site',
        'x-dsh-dotnet-agent-skills': '1',
      },
    }),
    response,
  )
  assert.equal(response.statusCode, 403)
})

test('update handler checks the manifest for a trusted request', async () => {
  const response = fakeResponse()
  await updateHandler()(
    fakeRequest({
      method: 'POST',
      headers: {
        host: '127.0.0.1:59844',
        origin: 'http://127.0.0.1:59844',
        'sec-fetch-site': 'same-origin',
        'x-dsh-dotnet-agent-skills': '1',
      },
    }),
    response,
  )
  assert.equal(response.statusCode, 200)
  assert.deepEqual(JSON.parse(response.body), { ok: true, result: { result: 'no-source' } })
})

test('update handler rejects a request without the action header', async () => {
  const response = fakeResponse()
  await updateHandler()(fakeRequest({ method: 'POST', headers: { host: '127.0.0.1:59844' } }), response)
  assert.equal(response.statusCode, 403)
})
