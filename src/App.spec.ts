import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import App from './App.vue'
import { createAppI18n } from './i18n'
import { createAppRouter } from './router'

function mountApp() {
  const router = createAppRouter(createMemoryHistory())
  const wrapper = mount(App, {
    global: {
      plugins: [createAppI18n(), createPinia(), router],
    },
  })
  return { wrapper, router }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('App', () => {
  it('shows the health status returned by the API', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'ok' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const { wrapper, router } = mountApp()
    await router.isReady()
    await flushPromises()

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/health')
    expect(wrapper.text()).toContain('Stato del servizio')
    expect(wrapper.text()).toContain('Casa')
    expect(wrapper.get('[data-testid="health-status"]').text()).toBe('ok')
  })

  it('shows a loading message until the API answers', async () => {
    let resolveFetch: (value: Response) => void = () => undefined
    let calls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        calls += 1
        if (calls === 1) {
          return new Promise<Response>((resolve) => {
            resolveFetch = resolve
          })
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => [],
        } as Response)
      }),
    )

    const { wrapper, router } = mountApp()
    await router.isReady()

    expect(wrapper.text()).toContain('Caricamento…')
    expect(wrapper.find('[data-testid="health-status"]').exists()).toBe(false)

    resolveFetch({ ok: true, status: 200, json: async () => ({ status: 'ok' }) } as Response)
    await flushPromises()
  })

  it('shows an Italian error when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))

    const { wrapper, router } = mountApp()
    await router.isReady()
    await flushPromises()

    expect(wrapper.text()).toContain('Servizio non raggiungibile')
    expect(wrapper.find('[data-testid="health-status"]').exists()).toBe(false)
  })

  it('shows an Italian error when the API responds with a failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({}),
      }),
    )

    const { wrapper, router } = mountApp()
    await router.isReady()
    await flushPromises()

    expect(wrapper.text()).toContain('Servizio non raggiungibile')
  })
})
