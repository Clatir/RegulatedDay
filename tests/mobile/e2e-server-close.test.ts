// The phone's E2E server (`tests/e2e-mobile/server.ts`, dryf FI #18): `close` never waits for the page's connections – one still
// sending its request (the phone's schedule asks OneDrive while the page lives on into `afterEach`) would hold it until the test's limit.
import { connect } from 'node:net'
import { describe, expect, it } from 'vitest'
import { startPhoneServer } from '../e2e-mobile/server'

describe('serwer E2E telefonu: close nie czeka na połączenia strony', () => {
  it('żądanie w trakcie wysyłania (treść niedokończona) – close kończy się od razu', async () => {
    const srv = await startPhoneServer()
    const { hostname, port } = new URL(srv.url)
    // The request reached the server's handler (it asks whether OneDrive is offline before reading the body).
    let arrived!: () => void
    const reached = new Promise<void>((r) => (arrived = r))
    Object.defineProperty(srv.drive, 'offline', {
      get: () => {
        arrived()
        return false
      }
    })
    const socket = connect(Number(port), hostname)
    await new Promise<void>((r) => socket.once('connect', () => r()))
    socket.on('error', () => undefined)
    const ended = new Promise<void>((r) => socket.once('close', () => r()))
    socket.write('PUT /v1.0/me/drive/root:/RD/x.json:/content HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 100\r\n\r\n{"a":')
    await reached
    let closed = false
    const closing = srv.close().then(() => (closed = true))
    await ended
    await closing
    expect(closed).toBe(true)
  })
})
