import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import { LIVE_INTERVAL_MS } from '../live'
import { createAppI18n } from '../i18n'
import { createAppRouter } from '../router'
import HomeView from './HomeView.vue'

function ok(body: unknown) {
  return { ok: true, status: 200, json: async () => body }
}

function event(id: string, message: string) {
  return { id, logged_at: new Date().toISOString(), level: 'INFO', category: 'device', message, data: {} }
}

function mountHome() {
  return mount(HomeView, {
    global: { plugins: [createAppI18n(), createAppRouter(createMemoryHistory())] },
  })
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('HomeView', () => {
  it('shows the last fifteen events instead of a handful', async () => {
    const rows = Array.from({ length: 30 }, (_value, index) =>
      event(`e${index}`, `evento.numero.${index}`),
    )
    const fetchMock = vi.fn(async (url: string) => {
      const path = String(url)
      if (path.startsWith('/api/health')) return ok({ status: 'ok' })
      if (path.startsWith('/api/events')) return ok(rows)
      return ok([])
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mountHome()
    await flushPromises()

    const cards = wrapper.findAll('ul.stack > li.card')
    expect(cards).toHaveLength(15)
    expect(wrapper.text()).toContain('evento.numero.0')
    expect(wrapper.text()).toContain('evento.numero.14')
    expect(wrapper.text()).not.toContain('evento.numero.15')
    // Ask the backend for what we show, instead of pulling a hundred rows.
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes('limit=15'))).toBe(true)

    wrapper.unmount()
  })

  it('keeps the card layout: a level chip and the time under the sentence', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const path = String(url)
        if (path.startsWith('/api/health')) return ok({ status: 'ok' })
        if (path.startsWith('/api/events')) return ok([event('a', 'sensor.reading')])
        return ok([])
      }),
    )

    const wrapper = mountHome()
    await flushPromises()

    const card = wrapper.get('ul.stack > li.card')
    expect(card.find('.chip').text()).toBe('Info')
    expect(card.find('.meta').text()).toMatch(/\d{2} \w{3}, \d{2}:\d{2} · device/)

    wrapper.unmount()
  })

  it('realigns with the database two and a half minutes after the first load', async () => {
    vi.useFakeTimers()
    let events: unknown[] = [event('1', 'primo.evento')]
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const path = String(url)
        if (path.startsWith('/api/health')) return ok({ status: 'ok' })
        if (path.startsWith('/api/events')) return ok(events)
        return ok([])
      }),
    )

    const wrapper = mountHome()
    await flushPromises()
    expect(wrapper.text()).toContain('primo.evento')

    events = [event('2', 'secondo.evento'), ...events]
    await vi.advanceTimersByTimeAsync(LIVE_INTERVAL_MS - 1)
    expect(wrapper.text()).not.toContain('secondo.evento')

    await vi.advanceTimersByTimeAsync(1)
    await flushPromises()
    expect(wrapper.text()).toContain('secondo.evento')

    wrapper.unmount()
  })

  it('does not fetch again while the page is in the background', async () => {
    vi.useFakeTimers()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).startsWith('/api/health')) return ok({ status: 'ok' })
      return ok([])
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mountHome()
    await flushPromises()
    const calls = fetchMock.mock.calls.length

    await vi.advanceTimersByTimeAsync(LIVE_INTERVAL_MS * 4)
    expect(fetchMock.mock.calls.length).toBe(calls)

    wrapper.unmount()
  })

  it('names the air conditioner a signal was sent to', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const path = String(url)
        if (path.startsWith('/api/health')) return ok({ status: 'ok' })
        if (path.startsWith('/api/events')) {
          return ok([
            {
              id: '1',
              logged_at: new Date().toISOString(),
              level: 'INFO',
              category: 'send',
              message: 'send.ok',
              data: { remote_id: 'rem', device_id: 'dev', name: 'clima 20' },
            },
          ])
        }
        if (path === '/api/devices') {
          return ok([
            {
              id: 'dev',
              name: 'Remote Camera',
              ip: '192.168.1.125',
              mac: 'aa',
              model: 'rm3_mini',
              auth_state: 'authenticated',
            },
          ])
        }
        if (path === '/api/devices/dev/remotes') {
          return ok([{ id: 'rem', device_id: 'dev', name: 'Condizionatore Camera', icon: 'climate' }])
        }
        return ok([])
      }),
    )

    const wrapper = mountHome()
    await flushPromises()

    expect(wrapper.text()).toContain('Inviato a Condizionatore Camera: clima 20')
    expect(wrapper.text()).not.toContain('sconosciuto')
    wrapper.unmount()
  })
})
