import { PIN } from './pin.js'
import { groupStatus, retryDownloads, sourceSnapshot, updateSkills } from './command.js'

/**
 * The bundle's Web panel data. The panel reads this over two exact same-origin
 * routes on the Harness web server: a read-only status snapshot and one retry
 * action guarded like the other local third-party panels.
 */
const STATUS_PATH = '/api/dsh-dotnet-agent-skills/status'
const RETRY_PATH = '/api/dsh-dotnet-agent-skills/retry'
const UPDATE_PATH = '/api/dsh-dotnet-agent-skills/update'
const ACTION_HEADER = 'x-dsh-dotnet-agent-skills'

export const inject = ['webServer']

/** The read-only snapshot the Web panel polls. */
export function statusHandler() {
  return async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { allow: 'GET, HEAD' })
      response.end()
      return
    }
    const snapshot = sourceSnapshot()
    sendJson(response, 200, {
      ok: true,
      pin: {
        repository: snapshot?.repository ?? PIN.repository,
        commit: snapshot?.commit ?? PIN.commit,
        bytes: snapshot?.bytes ?? PIN.bytes,
        files: snapshot?.files ?? PIN.files,
        sha256: snapshot?.sha256 ?? PIN.sha256,
      },
      install: snapshot
        ? {
            state: snapshot.state,
            error: snapshot.installError ?? snapshot.error,
            directory: snapshot.directory,
            origin: snapshot.origin,
            manifestUrl: snapshot.manifestUrl,
          }
        : null,
      groups: groupStatus(),
    })
  }
}

/** The panel's retry action, restricted to local same-origin requests. */
export function retryHandler() {
  return async (request, response) => {
    if (request.method !== 'POST') {
      response.writeHead(405, { allow: 'POST' })
      response.end()
      return
    }
    if (!isTrustedLocalRequest(request)) {
      sendJson(response, 403, { ok: false, error: 'rejected a non-local same-origin request' })
      return
    }
    const retried = retryDownloads()
    sendJson(response, 200, { ok: true, retried })
  }
}

/** The panel's manifest check, restricted to local same-origin requests. */
export function updateHandler() {
  return async (request, response) => {
    if (request.method !== 'POST') {
      response.writeHead(405, { allow: 'POST' })
      response.end()
      return
    }
    if (!isTrustedLocalRequest(request)) {
      sendJson(response, 403, { ok: false, error: 'rejected a non-local same-origin request' })
      return
    }
    const result = await updateSkills()
    sendJson(response, 200, { ok: true, result })
  }
}

export function apply(ctx) {
  ctx.effect(() =>
    ctx.webServer.register({ kind: 'exact', path: STATUS_PATH, handler: statusHandler() }),
  )
  ctx.effect(() =>
    ctx.webServer.register({ kind: 'exact', path: RETRY_PATH, handler: retryHandler() }),
  )
  ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: UPDATE_PATH, handler: updateHandler() }))
}

function sendJson(response, statusCode, value) {
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  response.end(JSON.stringify(value))
}

function header(request, name) {
  const value = request.headers?.[name]
  return Array.isArray(value) ? value[0] : value
}

function isLoopback(value) {
  const address = value?.toLowerCase().replace(/^\[|\]$/g, '')
  return (
    address === 'localhost' ||
    address === '::1' ||
    address?.startsWith('127.') === true ||
    address?.startsWith('::ffff:127.') === true
  )
}

function isTrustedLocalRequest(request) {
  if (header(request, ACTION_HEADER) !== '1') return false
  if (!isLoopback(request.socket?.remoteAddress)) return false
  const site = header(request, 'sec-fetch-site')
  if (site !== undefined && site !== 'same-origin') return false
  const host = header(request, 'host')
  if (!host) return false
  const origin = header(request, 'origin')
  if (!origin) {
    try {
      return isLoopback(new URL(`http://${host}`).hostname)
    } catch {
      return false
    }
  }
  try {
    const url = new URL(origin)
    return (url.protocol === 'http:' || url.protocol === 'https:') && isLoopback(url.hostname) && url.host === host
  } catch {
    return false
  }
}
