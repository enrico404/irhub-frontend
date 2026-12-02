import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError, listDevices, writeToken } from './api'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('api', () => {
  it('sends the saved token and reads devices', async () => {
    writeToken('local-secret')
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [{ id: 'room', name: 'Soggiorno' }],
    })
    vi.stubGlobal('fetch', fetchMock)

    const devices = await listDevices()

    expect(devices[0]?.name).toBe('Soggiorno')
    const headers = new Headers(fetchMock.mock.calls[0]?.[1].headers as Headers)
    expect(headers.get('Authorization')).toBe('Bearer local-secret')
  })

  it('keeps the server translation key when a request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ translation_key: 'errors.unauthorized', message: 'no' }),
      }),
    )

    await expect(listDevices()).rejects.toMatchObject({
      translationKey: 'errors.unauthorized',
    } satisfies Partial<ApiError>)
  })
})
