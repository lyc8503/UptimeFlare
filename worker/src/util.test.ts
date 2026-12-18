import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { webhookNotify } from './util'

const TOKEN = 'SECRET-TOKEN-123'
const AUTH = 'Bearer SECRET-AUTH-456'
const ORIGIN = 'https://hooks.example.com'
const URL_WITH_TOKEN = `${ORIGIN}/bot${TOKEN}/sendMessage`

describe('webhookNotify', () => {
  let fetchMock: ReturnType<typeof vi.fn>
  let logSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const loggedText = () => logSpy.mock.calls.map((args: unknown[]) => args.join(' ')).join('\n')

  it('sends form payloads to the full URL without logging secrets', async () => {
    await webhookNotify(
      {
        url: URL_WITH_TOKEN,
        payloadType: 'x-www-form-urlencoded',
        payload: { text: '$MSG' },
        headers: { Authorization: AUTH },
      },
      'site is down'
    )

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(URL_WITH_TOKEN)
    expect(init.method).toBe('POST')
    expect(init.body).toBe('text=site+is+down')
    expect(init.headers.get('authorization')).toBe(AUTH)
    expect(loggedText()).not.toContain(TOKEN)
    expect(loggedText()).not.toContain(AUTH)
    expect(loggedText()).toContain(ORIGIN)
    expect(loggedText()).toContain('site is down')
  })

  it('sends json payloads to the full URL without logging secrets', async () => {
    await webhookNotify(
      {
        url: URL_WITH_TOKEN,
        payloadType: 'json',
        payload: { text: '$MSG', chat: 'chat-secret-789' },
        headers: { Authorization: AUTH },
      },
      'site is down'
    )

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(URL_WITH_TOKEN)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ text: 'site is down', chat: 'chat-secret-789' })
    expect(loggedText()).not.toContain(TOKEN)
    expect(loggedText()).not.toContain(AUTH)
    expect(loggedText()).not.toContain('chat-secret-789')
  })

  it('sends param payloads as query parameters without logging secrets', async () => {
    await webhookNotify(
      {
        url: `${ORIGIN}/send/${TOKEN}`,
        payloadType: 'param',
        payload: { msg: '$MSG', key: 'query-secret-321' },
        headers: { Authorization: AUTH },
      },
      'site is down'
    )

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`${ORIGIN}/send/${TOKEN}?msg=site+is+down&key=query-secret-321`)
    expect(init.method).toBe('GET')
    expect(init.body).toBeUndefined()
    expect(loggedText()).not.toContain(TOKEN)
    expect(loggedText()).not.toContain('query-secret-321')
    expect(loggedText()).not.toContain(AUTH)
  })
})
