import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import App from './App.vue'
import { createAppI18n } from './i18n'

function mountApp() {
  return mount(App, {
    global: {
      plugins: [createAppI18n()],
    },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('App', () => {
  it('shows the health status returned by the API', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'ok' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mountApp()
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith('/api/health')
    expect(wrapper.text()).toContain('Stato del servizio')
    expect(wrapper.get('[data-testid="health-status"]').text()).toBe('ok')
  })

  it('shows a loading message until the API answers', async () => {
    let resolveFetch: (value: Response) => void = () => undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve
          }),
      ),
    )

    const wrapper = mountApp()

    expect(wrapper.text()).toContain('Caricamento…')
    expect(wrapper.find('[data-testid="health-status"]').exists()).toBe(false)

    resolveFetch({ ok: true, json: async () => ({ status: 'ok' }) } as Response)
    await flushPromises()
  })

  it('shows an Italian error when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))

    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.text()).toContain('Servizio non raggiungibile')
    expect(wrapper.find('[data-testid="health-status"]').exists()).toBe(false)
  })

  it('shows an Italian error when the API responds with a failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({}),
      }),
    )

    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.text()).toContain('Servizio non raggiungibile')
  })
})
