import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAppI18n } from '../i18n'
import { mideaSample, readMidea } from '../midea'
import RemotesView from './RemotesView.vue'

const device = {
  id: 'dev',
  name: 'Sala',
  ip: '192.168.1.20',
  mac: 'aa:bb:cc:dd:ee:ff',
  model: 'rm4_mini',
  auth_state: 'authenticated',
}

const remote = { id: 'rem', device_id: 'dev', name: 'Condizionatore', icon: 'climate' }

function ok(body: unknown) {
  return { ok: true, status: 200, json: async () => body }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('RemotesView', () => {
  it('names the errors a person can hit while setting up a hub', () => {
    const i18n = createAppI18n()
    expect(i18n.global.te('errors.ip')).toBe(true)
    expect(i18n.global.te('errors.tapo.auth')).toBe(true)
    expect(i18n.global.te('errors.sensor.in_use')).toBe(true)
    expect(i18n.global.te('errors.sensor.url')).toBe(true)
    expect(i18n.global.te('errors.code.frame')).toBe(true)
    expect(i18n.global.te('errors.device.not_found')).toBe(true)
  })

  it('shows on the display whether the air conditioner is off', async () => {
    vi.spyOn(window, 'setInterval').mockImplementation(() => 1)
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const path = String(url)
      if (path === '/api/devices') return ok([device])
      if (path.endsWith('/remotes')) return ok([{ ...remote, power: 'off', target_c: 20 }])
      if (path.endsWith('/codes')) return ok([])
      if (path === '/api/sensors') return ok([])
      if (path.includes('follow')) return ok([])
      return ok([])
    }))

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })

    await vi.waitFor(() => expect(wrapper.get('.lcd-power').text()).toBe('Spento'))
    expect(wrapper.get('.lcd').classes()).toContain('is-off')
    expect(wrapper.get('.lcd-target').text()).toBe('20°')
  })

  it('keeps the sensor the user picked when an older reading arrives later', async () => {
    let releaseLater: () => void = () => undefined
    const laterReading = new Promise<void>((resolve) => {
      releaseLater = resolve
    })
    let refresh: (() => void) | undefined
    let hold = false
    vi.spyOn(window, 'setInterval').mockImplementation((handler) => {
      refresh = handler as () => void
      return 1
    })
    const now = new Date().toISOString()
    const fetchMock = vi.fn(async (url: string) => {
        const path = String(url)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([remote])
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors') {
          return ok([
            { id: 'a', name: 'Primo', adapter_type: 'manual' },
            { id: 'b', name: 'Secondo', adapter_type: 'manual' },
          ])
        }
        if (path === '/api/follow-me/status' || path === '/api/follow-me') return ok([])
        if (path.startsWith('/api/sensors/a/readings')) {
          if (hold) await laterReading
          return ok([{ id: 'r1', sensor_id: 'a', temperature_c: 18.5, humidity_pct: null, recorded_at: now }])
        }
        if (path.startsWith('/api/sensors/b/readings')) {
          return ok([{ id: 'r2', sensor_id: 'b', temperature_c: 22, humidity_pct: null, recorded_at: now }])
        }
        return ok([])
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Condizionatore'))
    await wrapper.findAll('[aria-label="Segui"]')[0]!.trigger('click')
    await flushPromises()
    await vi.waitFor(() => expect(wrapper.text()).toContain('Secondo'))
    const first = wrapper.findAll('button').find((button) => button.text() === 'Primo')
    expect(first).toBeTruthy()
    await first!.trigger('click')
    await flushPromises()
    const sensorPatch = fetchMock.mock.calls
      .map((call) => String((call as [string, RequestInit?])[1]?.body ?? ''))
      .find((body) => body.includes('"sensor_id":"a"'))
    expect(sensorPatch).toBeTruthy()
    const before = fetchMock.mock.calls.filter((call) => String(call[0]).includes('/sensors/a/readings')).length
    hold = true
    refresh?.()
    await vi.waitFor(() => {
      const reads = fetchMock.mock.calls.filter((call) => String(call[0]).includes('/sensors/a/readings')).length
      expect(reads).toBe(before + 1)
    })

    const second = wrapper.findAll('button').find((button) => button.text() === 'Secondo')
    expect(second).toBeTruthy()
    await second!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('22,0°'))
    releaseLater()
    await flushPromises()

    expect(wrapper.text()).toContain('22,0°')
    expect(wrapper.text()).not.toContain('18,5°')
    const secondPatch = fetchMock.mock.calls
      .map((call) => String((call as [string, RequestInit?])[1]?.body ?? ''))
      .find((body) => body.includes('"sensor_id":"b"'))
    expect(secondPatch).toBeTruthy()
    wrapper.unmount()
  })

  it('does not delete the current Follow profile when the new one cannot be saved', async () => {
    const calls: string[] = []
    const now = new Date().toISOString()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') calls.push(`${method} ${path}`)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([remote])
        if (path.endsWith('/codes')) {
          return ok([
            { id: 'c21', remote_id: 'rem', name: 'ifeel-21', frame_hex: 'aa' },
            { id: 'on', remote_id: 'rem', name: 'ifeel-on', frame_hex: 'bb' },
          ])
        }
        if (path === '/api/sensors') return ok([{ id: 'a', name: 'Primo', adapter_type: 'manual' }])
        if (path.startsWith('/api/sensors/a/readings')) {
          return ok([{ id: 'r1', sensor_id: 'a', temperature_c: 21, humidity_pct: null, recorded_at: now }])
        }
        if (path === '/api/follow-me/status') return ok([])
        if (path === '/api/follow-me' && method === 'GET') {
          return ok([{ id: 'old', name: 'Vecchio', device_id: 'dev', sensor_id: 'a', mode: 'live', enabled: false }])
        }
        if (path === '/api/codecs') return ok({ id: 'codec' })
        if (path === '/api/follow-me' && method === 'POST') {
          return { ok: false, status: 500, json: async () => ({ translation_key: 'errors.generic', message: 'no' }) }
        }
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Condizionatore'))
    const follow = wrapper.findAll('[aria-label="Segui"]')[0]
    expect(follow).toBeTruthy()
    await follow!.trigger('click')
    await flushPromises()
    const sensor = wrapper.findAll('button').find((button) => button.text() === 'Primo')
    expect(sensor).toBeTruthy()
    await sensor!.trigger('click')
    await flushPromises()
    await follow!.trigger('click')
    await flushPromises()

    expect(calls.filter((call) => call.startsWith('DELETE'))).toEqual([])
    expect(calls).toContain('POST /api/codecs')
    expect(calls).toContain('POST /api/follow-me')
    wrapper.unmount()
  })

  it('saves a sensor again when the same child is on a different hub', async () => {
    const posts: string[] = []
    const now = new Date().toISOString()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        if ((init?.method ?? 'GET') === 'POST' && path === '/api/sensors') posts.push(String(init?.body))
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([remote])
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors/tapo/account') return ok(null)
        if (path === '/api/sensors/tapo/hubs') {
          return ok([{ ip: '192.168.1.50', mac: 'aa:bb:cc:dd:ee:02', model: 'H100', name: 'H100' }])
        }
        if (path === '/api/sensors/tapo') {
          return ok([{ child_id: 'c1', name: 'Soggiorno', model: 'T310', temperature_c: 21, humidity_pct: 40 }])
        }
        if (path === '/api/sensors' && (init?.method ?? 'GET') === 'GET') {
          return ok([
            {
              id: 'old',
              name: 'Vecchio',
              adapter_type: 'tapo',
              config: { child_id: 'c1', host: '192.168.1.10', password_set: true },
            },
          ])
        }
        if (path.startsWith('/api/sensors/') && path.includes('/readings')) {
          return ok([{ id: 'r1', sensor_id: 'old', temperature_c: 21, humidity_pct: null, recorded_at: now }])
        }
        if (path === '/api/follow-me/status' || path === '/api/follow-me') return ok([])
        if (path === '/api/sensors' && init?.method === 'POST') {
          return { ok: true, status: 201, json: async () => ({ id: 'new', name: 'Soggiorno', adapter_type: 'tapo' }) }
        }
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Condizionatore'))
    await wrapper.findAll('[aria-label="Segui"]')[0]!.trigger('click')
    await flushPromises()
    await vi.waitFor(() => expect(wrapper.text()).toContain('Vecchio'))
    expect(wrapper.get('details.manual input').attributes('inputmode')).toBe('decimal')
    const search = wrapper.findAll('button').find((button) => button.text() === 'Cerca hub in rete')
    expect(search).toBeTruthy()
    await search!.trigger('click')
    await flushPromises()
    const chosen = wrapper.findAll('button').find((button) => button.text().includes('Selezionato'))
    expect(chosen).toBeTruthy()
    await chosen!.trigger('click')
    const email = wrapper.get('input[type="email"]')
    const password = wrapper.get('input[type="password"]')
    await email.setValue('casa@example.com')
    await password.setValue('secret-tapo')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    const use = wrapper.findAll('button').find((button) => button.text().startsWith('Usa'))
    expect(use).toBeTruthy()
    await use!.trigger('click')
    await flushPromises()

    expect(posts.some((body) => body.includes('192.168.1.50'))).toBe(true)
    wrapper.unmount()
  })

  it('learns the + button once, then raises the shown temperature each time it is sent', async () => {
    const calls: string[] = []
    let codes: { id: string; remote_id: string; name: string; frame_hex: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') calls.push(`${method} ${path} ${String(init?.body ?? '')}`)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([remote])
        if (path.endsWith('/codes') && method === 'GET') return ok(codes)
        if (path.endsWith('/learn') && method === 'POST') {
          codes = [...codes, { id: 'up', remote_id: 'rem', name: 'up', frame_hex: 'bb' }]
          return ok({ id: 'up', remote_id: 'rem', name: 'up', frame_hex: 'bb' })
        }
        if (path.includes('/send')) return ok({})
        if (path === '/api/sensors') return ok([])
        if (path === '/api/follow-me' || path === '/api/follow-me/status') return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.get('.lcd-target').text()).toBe('22°'))
    const up = wrapper.get('[aria-label="Aumenta"]')
    expect(up.classes()).toContain('is-missing')
    expect(wrapper.text()).not.toContain('Tasto non ancora imparato')

    await up.trigger('click')
    await flushPromises()
    expect(wrapper.get('.lcd-target').text()).toBe('22°')
    expect(calls.some((call) => call.includes('/learn') && call.includes('"name":"up"'))).toBe(true)
    expect(calls.some((call) => call.includes('"name":"23"'))).toBe(false)

    await up.trigger('click')
    await flushPromises()
    expect(wrapper.get('.lcd-target').text()).toBe('23°')
    expect(calls.filter((call) => call.startsWith('POST /api/codes/up/send'))).toHaveLength(1)

    await up.trigger('click')
    await flushPromises()
    expect(wrapper.get('.lcd-target').text()).toBe('24°')
    expect(calls.filter((call) => call.startsWith('POST /api/codes/up/send'))).toHaveLength(2)
    expect(calls.filter((call) => call.includes('/learn'))).toHaveLength(1)
    expect(calls.some((call) => call.includes('"target_c":24'))).toBe(true)
    wrapper.unmount()
  })

  it('lowers the shown temperature by sending the same − command', async () => {
    const calls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') calls.push(`${method} ${path} ${String(init?.body ?? '')}`)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([{ ...remote, target_c: 23 }])
        if (path.endsWith('/codes') && method === 'GET') {
          return ok([{ id: 'down', remote_id: 'rem', name: 'down', frame_hex: 'aa' }])
        }
        if (path.includes('/send')) return ok({})
        if (path === '/api/sensors') return ok([])
        if (path === '/api/follow-me' || path === '/api/follow-me/status') return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.get('.lcd-target').text()).toBe('23°'))
    expect(wrapper.text()).toContain('Diminuisci')
    await wrapper.get('[aria-label="Diminuisci"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('.lcd-target').text()).toBe('22°')
    expect(calls.some((call) => call.startsWith('POST /api/codes/down/send'))).toBe(true)
    expect(calls.some((call) => call.includes('/learn'))).toBe(false)
    expect(calls.some((call) => call.includes('"target_c":22'))).toBe(true)
    wrapper.unmount()
  })

  it('sets 24 from 23 and 22 from 23 instead of repeating the same two signals', async () => {
    const calls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') calls.push(`${method} ${path} ${String(init?.body ?? '')}`)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([{ ...remote, target_c: 23 }])
        if (path.endsWith('/codes') && method === 'GET') {
          return ok([{ id: 'up', remote_id: 'rem', name: 'up', frame_hex: mideaSample(23) }])
        }
        if (path.includes('/send')) return ok({})
        if (path === '/api/sensors') return ok([])
        if (path === '/api/follow-me' || path === '/api/follow-me/status') return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.get('.lcd-target').text()).toBe('23°'))
    await wrapper.get('[aria-label="Aumenta"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('.lcd-target').text()).toBe('24°')

    wrapper.unmount()

    const again = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(again.get('.lcd-target').text()).toBe('23°'))
    await again.get('[aria-label="Diminuisci"]').trigger('click')
    await flushPromises()
    expect(again.get('.lcd-target').text()).toBe('22°')

    const sent = calls
      .filter((call) => call.startsWith('POST /api/devices/dev/send'))
      .map((call) => readMidea(JSON.parse(call.slice(call.indexOf('{'))).frame_hex)?.temp)
    expect(sent).toEqual([24, 22])
    expect(calls.some((call) => call.includes('/learn'))).toBe(false)
    again.unmount()
  })

  it('enables automatic Midea Follow Me with only a sensor and no ifeel codes', async () => {
    const calls: { method: string; path: string; body?: Record<string, unknown> }[] = []
    const now = new Date().toISOString()
    let profiles: { id: string; name: string; device_id: string; sensor_id: string; mode: string; enabled: boolean }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') {
          calls.push({
            method,
            path,
            body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined,
          })
        }
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([{ ...remote, sensor_id: 'a' }])
        if (path.endsWith('/codes')) {
          return ok([{ id: 'p1', remote_id: 'rem', name: 'power', frame_hex: mideaSample(21) }])
        }
        if (path === '/api/sensors') return ok([{ id: 'a', name: 'Sensore Sala', adapter_type: 'tapo' }])
        if (path.startsWith('/api/sensors/a/readings')) {
          return ok([{ id: 'r1', sensor_id: 'a', temperature_c: 19.4, humidity_pct: 50, recorded_at: now }])
        }
        if (path === '/api/codecs' && method === 'POST') return ok({ id: 'midea-codec' })
        if (path === '/api/follow-me' && method === 'GET') return ok(profiles)
        if (path === '/api/follow-me' && method === 'POST') {
          profiles = [{ id: 'prof-1', name: 'Segui Condizionatore', device_id: 'dev', sensor_id: 'a', mode: 'live', enabled: false }]
          return ok(profiles[0])
        }
        if (path === '/api/follow-me/prof-1/enable') {
          profiles = [{ ...profiles[0]!, enabled: true }]
          return ok(profiles[0])
        }
        if (path === '/api/follow-me/prof-1/activate') {
          return ok({ profile_id: 'prof-1', state: 'running', detail: null, health: 'ok', sensor_c: 19.4, reported_c: 19 })
        }
        if (path === '/api/follow-me/status') {
          return ok(
            profiles.length
              ? [{ profile_id: 'prof-1', state: 'running', detail: null, health: 'ok', sensor_c: 19.4, reported_c: 19, sent_at: now }]
              : [],
          )
        }
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Automatico · ogni 3 min'))
    await wrapper.get('[aria-label="Segui"]').trigger('click')
    await flushPromises()

    const codecCall = calls.find((call) => call.path === '/api/codecs')
    expect(codecCall?.body).toMatchObject({
      type: 'protocol',
      config: { protocol: 'midea_follow_me', tail_byte: 0x6e },
    })
    const profileCall = calls.find((call) => call.path === '/api/follow-me')
    expect(profileCall?.body).toMatchObject({
      codec_id: 'midea-codec',
      interval_seconds: 180,
      activation_code_id: null,
      mode: 'live',
    })
    expect(calls.some((call) => call.path === '/api/follow-me/prof-1/activate')).toBe(true)
    wrapper.unmount()
  })

  it('loads the saved Tapo account and lists its sensors without asking again', async () => {
    const calls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') calls.push(`${method} ${path} ${String(init?.body ?? '')}`)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([remote])
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors') return ok([])
        if (path === '/api/follow-me' || path === '/api/follow-me/status') return ok([])
        if (path === '/api/sensors/tapo/account') {
          return ok({ host: '192.168.1.84', username: 'casa@example.com', password_set: true })
        }
        if (path === '/api/sensors/tapo') {
          return ok([{ child_id: 'c1', name: 'Sensore Sala', model: 'T310', temperature_c: 19.7, humidity_pct: 50 }])
        }
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('casa@example.com'))
    await vi.waitFor(() => expect(wrapper.text()).toContain('Sensore Sala'))

    const discovery = calls.find((call) => call.includes('/api/sensors/tapo '))
    expect(discovery).toContain('"password":""')
    expect(wrapper.get('input[type="password"]').attributes('required')).toBeUndefined()
    wrapper.unmount()
  })

  it('saves the chosen fan speed even before the button is learned, auto included', async () => {
    const calls: string[] = []
    let saved = 'auto'
    let codes: { id: string; remote_id: string; name: string; frame_hex: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') calls.push(`${method} ${path} ${String(init?.body ?? '')}`)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([{ ...remote, fan_level: saved }])
        if (path.endsWith('/codes') && method === 'GET') return ok(codes)
        if (path.endsWith('/learn') && method === 'POST') {
          const name = String((JSON.parse(String(init?.body)) as { name: string }).name)
          codes = [...codes, { id: name, remote_id: 'rem', name, frame_hex: 'aa' }]
          return ok({ id: name, remote_id: 'rem', name, frame_hex: 'aa' })
        }
        if (path.includes('/send')) return ok({})
        if (path.startsWith('/api/remotes/rem') && method === 'PATCH') {
          const parsed = JSON.parse(String(init?.body)) as { fan_level?: string | null }
          if (parsed.fan_level) saved = parsed.fan_level
          return ok({ ...remote, fan_level: saved })
        }
        if (path === '/api/sensors') return ok([])
        if (path === '/api/follow-me' || path === '/api/follow-me/status') return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.get('.lcd-target').text()).toBe('22°'))
    expect(wrapper.get('[aria-label="Auto"]').classes()).toContain('is-on')

    await wrapper.get('[aria-label="Ventola 3"]').trigger('click')
    await flushPromises()

    expect(calls.some((call) => call.includes('/learn') && call.includes('"name":"fan-3"'))).toBe(true)
    expect(calls).toContain(
      'PATCH /api/remotes/rem ' +
        JSON.stringify({
          name: null,
          sensor_id: null,
          clear_sensor: false,
          target_c: null,
          fan_level: '3',
        }),
    )
    expect(wrapper.get('[aria-label="Ventola 3"]').classes()).toContain('is-on')
    wrapper.unmount()

    const again = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(again.get('[aria-label="Ventola 3"]').classes()).toContain('is-on'))

    await again.get('[aria-label="Auto"]').trigger('click')
    await flushPromises()
    expect(calls.some((call) => call.includes('"fan_level":"auto"'))).toBe(true)
    expect(again.get('[aria-label="Auto"]').classes()).toContain('is-on')
    expect(again.get('[aria-label="Ventola 3"]').classes()).not.toContain('is-on')
    again.unmount()
  })

  it('clones the climate onto the chosen broadlink and sensor', async () => {
    const posts: { path: string; body: string }[] = []
    const camera = { ...device, id: 'dev-2', name: 'Camera' }
    const copy = {
      id: 'rem-2',
      device_id: 'dev-2',
      name: 'Condizionatore camera',
      icon: 'climate',
      sensor_id: 'b',
      target_c: 22,
      fan_level: 'auto',
      follow_profile_id: null,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method === 'POST') posts.push({ path, body: String(init?.body ?? '') })
        if (path === '/api/devices') return ok([device, camera])
        if (path.endsWith('/clone')) return ok(copy)
        if (path.includes('/dev-2/remotes')) return ok([copy])
        if (path.endsWith('/remotes')) return ok([remote])
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors') {
          return ok([
            { id: 'a', name: 'Sala', adapter_type: 'manual' },
            { id: 'b', name: 'Camera', adapter_type: 'manual' },
          ])
        }
        if (path === '/api/follow-me' || path === '/api/follow-me/status') return ok([])
        if (path.includes('/readings')) return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Condizionatore'))
    const clone = wrapper.findAll('button').find((button) => button.text() === 'Clona')
    expect(clone).toBeTruthy()
    await clone!.trigger('click')
    await flushPromises()
    await wrapper.get('input[name="clone-name"]').setValue('Condizionatore camera')
    await wrapper.get('select[name="clone-device"]').setValue('dev-2')
    await wrapper.get('select[name="clone-sensor"]').setValue('b')
    const cloneForm = wrapper.findAll('form').find((form) => form.find('input[name="clone-name"]').exists())
    expect(cloneForm).toBeTruthy()
    await cloneForm!.trigger('submit')
    await flushPromises()

    const call = posts.find((item) => item.path.endsWith('/clone'))
    expect(call?.body).toBe(
      JSON.stringify({ name: 'Condizionatore camera', device_id: 'dev-2', sensor_id: 'b' }),
    )
    await vi.waitFor(() => expect(wrapper.text()).toContain('Condizionatore camera'))
    wrapper.unmount()
  })

  it('keeps the source Follow Me off the switch of a same-device clone', async () => {
    const calls: string[] = []
    localStorage.setItem('irhub.cloned-follow', JSON.stringify({ 'rem-2': 'prof-2' }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') calls.push(`${method} ${path}`)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) {
          return ok([
            { ...remote, name: 'Sala', sensor_id: 'a' },
            { id: 'rem-2', device_id: 'dev', name: 'Camera', icon: 'climate', sensor_id: 'b' },
          ])
        }
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors') {
          return ok([
            { id: 'a', name: 'Sala', adapter_type: 'manual' },
            { id: 'b', name: 'Camera', adapter_type: 'manual' },
          ])
        }
        if (path === '/api/follow-me' && method === 'GET') {
          return ok([
            { id: 'prof-1', name: 'Segui Sala', device_id: 'dev', sensor_id: 'a', mode: 'live', enabled: true },
            { id: 'prof-2', name: 'Segui Camera', device_id: 'dev', sensor_id: 'b', mode: 'live', enabled: false },
          ])
        }
        if (path === '/api/follow-me/status') return ok([])
        if (path.includes('/readings')) return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Camera'))
    await wrapper.findAll('button').find((button) => button.text().includes('Camera'))!.trigger('click')
    await flushPromises()

    expect(wrapper.get('[aria-label="Segui"]').attributes('aria-checked')).toBe('false')
    expect(calls.some((call) => call.includes('/follow-me/'))).toBe(false)
    wrapper.unmount()
  })

  it('keeps Segui off when the clone uses the same sensor as the source', async () => {
    localStorage.setItem('irhub.cloned-follow', JSON.stringify({ 'rem-2': 'prof-2' }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) {
          return ok([
            { ...remote, name: 'Sala', sensor_id: 'a' },
            { id: 'rem-2', device_id: 'dev', name: 'Camera', icon: 'climate', sensor_id: 'a' },
          ])
        }
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors') return ok([{ id: 'a', name: 'Sala', adapter_type: 'manual' }])
        if (path === '/api/follow-me' && method === 'GET') {
          return ok([
            { id: 'prof-1', name: 'Segui Sala', device_id: 'dev', sensor_id: 'a', mode: 'live', enabled: true },
            { id: 'prof-2', name: 'Segui Camera', device_id: 'dev', sensor_id: 'a', mode: 'live', enabled: false },
          ])
        }
        if (path === '/api/follow-me/status' || path.includes('/readings')) return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Camera'))
    await wrapper.findAll('button').find((button) => button.text().includes('Camera'))!.trigger('click')
    await flushPromises()

    expect(wrapper.get('[aria-label="Segui"]').attributes('aria-checked')).toBe('false')
    wrapper.unmount()
  })

  it('offers the hub sensors when cloning, not a leftover manual sensor', async () => {
    const posts: { path: string; body: string }[] = []
    const cameraRm = { ...device, id: 'dev-2', name: 'Camera RM' }
    const copy = {
      id: 'rem-2',
      device_id: 'dev-2',
      name: 'Condizionatore copia',
      icon: 'climate',
      sensor_id: 'cam',
      target_c: 22,
      fan_level: 'auto',
      follow_profile_id: null,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method === 'POST') posts.push({ path, body: String(init?.body ?? '') })
        if (path === '/api/devices') return ok([device, cameraRm])
        if (path.endsWith('/clone')) return ok(copy)
        if (path.includes('/dev-2/remotes')) return ok([copy])
        if (path.endsWith('/remotes')) return ok([{ ...remote, sensor_id: 'sala' }])
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors' && method === 'POST') {
          return ok({ id: 'cam', name: 'Sensore Camera', adapter_type: 'tapo' })
        }
        if (path === '/api/sensors') {
          return ok([
            { id: 'stanza', name: 'Stanza', adapter_type: 'manual', config: {} },
            {
              id: 'sala',
              name: 'Sensore Sala',
              adapter_type: 'tapo',
              config: { child_id: 'sala-child', host: '192.168.1.84' },
            },
          ])
        }
        if (path === '/api/sensors/tapo/account') {
          return ok({ host: '192.168.1.84', username: 'casa@example.com', password_set: true })
        }
        if (path === '/api/sensors/tapo') {
          return ok([
            { child_id: 'sala-child', name: 'Sensore Sala', model: 'T315', temperature_c: 20.5, humidity_pct: 60 },
            { child_id: 'cam-child', name: 'Sensore Camera', model: 'T315', temperature_c: 16, humidity_pct: 64 },
          ])
        }
        if (path.includes('/poll')) {
          return ok({ id: 'r', sensor_id: 'sala', temperature_c: 20.5, humidity_pct: 60, recorded_at: new Date().toISOString() })
        }
        if (path === '/api/follow-me' || path === '/api/follow-me/status' || path.includes('/readings')) return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Clona'))
    await wrapper.findAll('button').find((button) => button.text() === 'Clona')!.trigger('click')
    await flushPromises()
    const select = wrapper.get('select[name="clone-sensor"]')
    expect(select.findAll('option').map((option) => option.text())).toEqual(['Sensore Sala', 'Sensore Camera'])
    expect((select.element as HTMLSelectElement).value).toBe('cam-child')
    const cloneForm = wrapper.findAll('form').find((form) => form.find('input[name="clone-name"]').exists())
    expect(cloneForm).toBeTruthy()
    await cloneForm!.trigger('submit')
    await flushPromises()

    const created = posts.find((item) => item.path === '/api/sensors')
    expect(created?.body).toContain('"child_id":"cam-child"')
    expect(created?.body).toContain('Sensore Camera')
    const call = posts.find((item) => item.path.endsWith('/clone'))
    expect(call?.body).toContain('"sensor_id":"cam"')
    wrapper.unmount()
  })

  it('offers the only sensor in the clone form and can close it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const path = String(url)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([{ ...remote, sensor_id: 'a' }])
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors') return ok([{ id: 'a', name: 'Sala', adapter_type: 'manual' }])
        if (path === '/api/follow-me' || path === '/api/follow-me/status' || path.includes('/readings')) return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Clona'))
    await wrapper.findAll('button').find((button) => button.text() === 'Clona')!.trigger('click')
    await flushPromises()
    expect((wrapper.get('select[name="clone-sensor"]').element as HTMLSelectElement).value).toBe('a')
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
    await wrapper.findAll('button').find((button) => button.text() === 'Annulla')!.trigger('click')
    expect(wrapper.find('input[name="clone-name"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('learns swing from the original remote, then sends it', async () => {
    const calls: string[] = []
    let codes: { id: string; remote_id: string; name: string; frame_hex: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') calls.push(`${method} ${path} ${String(init?.body ?? '')}`)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([remote])
        if (path.endsWith('/codes') && method === 'GET') return ok(codes)
        if (path.endsWith('/learn') && method === 'POST') {
          codes = [...codes, { id: 'swing', remote_id: 'rem', name: 'swing', frame_hex: 'cc' }]
          return ok({ id: 'swing', remote_id: 'rem', name: 'swing', frame_hex: 'cc' })
        }
        if (path.includes('/send')) return ok({})
        if (path === '/api/sensors') return ok([])
        if (path === '/api/follow-me' || path === '/api/follow-me/status') return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Swing'))
    const swing = wrapper.findAll('button').find((button) => button.text() === 'Swing')
    expect(swing).toBeTruthy()
    expect(swing!.classes()).toContain('is-missing')

    await swing!.trigger('click')
    await flushPromises()
    expect(calls.some((call) => call.includes('/learn') && call.includes('"name":"swing"'))).toBe(true)
    expect(wrapper.findAll('button').find((button) => button.text() === 'Swing')!.classes()).not.toContain(
      'is-missing',
    )

    await wrapper.findAll('button').find((button) => button.text() === 'Swing')!.trigger('click')
    await flushPromises()
    expect(calls.filter((call) => call.startsWith('POST /api/codes/swing/send'))).toHaveLength(1)
    wrapper.unmount()
  })

  it('renames a climate that is already set up', async () => {
    const patches: { path: string; body: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method === 'PATCH') {
          patches.push({ path, body: String(init?.body ?? '') })
          const body = JSON.parse(String(init?.body ?? '{}')) as { name?: string }
          return ok({ ...remote, name: body.name })
        }
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([remote])
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors') return ok([])
        if (path === '/api/follow-me' || path === '/api/follow-me/status' || path.includes('/readings')) return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.find('[data-action="rename-remote"]').exists()).toBe(true))
    await wrapper.get('[data-action="rename-remote"]').trigger('click')
    const input = wrapper.get('input[name="remote-name"]')
    expect((input.element as HTMLInputElement).value).toBe('Condizionatore')
    await input.setValue('  Camera  ')
    const form = wrapper.findAll('form').find((item) => item.find('input[name="remote-name"]').exists())
    expect(form).toBeTruthy()
    await form!.trigger('submit')
    await flushPromises()

    expect(patches).toHaveLength(1)
    expect(patches[0]?.path).toBe('/api/remotes/rem')
    expect(JSON.parse(patches[0]?.body ?? '{}')).toMatchObject({
      name: 'Camera',
      clear_sensor: false,
      sensor_id: null,
      target_c: null,
      fan_level: null,
    })
    expect(wrapper.text()).toContain('Camera')
    expect(wrapper.find('input[name="remote-name"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renames the broadlink shown above the climate', async () => {
    const patches: { path: string; body: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method === 'PATCH') {
          patches.push({ path, body: String(init?.body ?? '') })
          const body = JSON.parse(String(init?.body ?? '{}')) as { name?: string }
          return ok({ ...device, name: body.name })
        }
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([remote])
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors') return ok([])
        if (path === '/api/follow-me' || path === '/api/follow-me/status' || path.includes('/readings')) return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.find('[data-action="rename-device"]').exists()).toBe(true))
    await wrapper.get('[data-action="rename-device"]').trigger('click')
    const input = wrapper.get('input[name="device-name"]')
    expect((input.element as HTMLInputElement).value).toBe('Sala')
    await input.setValue('  Soggiorno  ')
    const form = wrapper.findAll('form').find((item) => item.find('input[name="device-name"]').exists())
    expect(form).toBeTruthy()
    await form!.trigger('submit')
    await flushPromises()

    expect(patches).toHaveLength(1)
    expect(patches[0]?.path).toBe('/api/devices/dev')
    expect(JSON.parse(patches[0]?.body ?? '{}')).toEqual({ name: 'Soggiorno' })
    expect(wrapper.text()).toContain('Soggiorno')
    expect(wrapper.find('input[name="device-name"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('asks for the brand when adding a climate and posts the choice', async () => {
    const calls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') calls.push(`${method} ${path} ${String(init?.body ?? '')}`)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes') && method === 'POST') {
          return { ok: true, status: 201, json: async () => ({ ...remote, id: 'new', brand: 'other' }) }
        }
        if (path.endsWith('/remotes')) return ok([remote])
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors') return ok([])
        if (path === '/api/follow-me' || path === '/api/follow-me/status') return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Aggiungi condizionatore'))
    const add = wrapper.findAll('button').find((button) => button.text() === 'Aggiungi condizionatore')
    expect(add).toBeTruthy()
    await add!.trigger('click')
    expect(wrapper.get('[data-action="add-brand-midea"]').attributes('aria-checked')).toBe('true')
    await wrapper.get('[data-action="add-brand-other"]').trigger('click')
    await wrapper.get('input[name="climate-name"]').setValue('Camera')
    const form = wrapper.findAll('form').find((item) => item.find('[data-action="add-brand-other"]').exists())
    expect(form).toBeTruthy()
    await form!.trigger('submit')
    await flushPromises()

    const posted = calls.find((call) => call.startsWith('POST') && call.includes('/remotes'))
    expect(posted).toBeTruthy()
    expect(JSON.parse(posted!.slice(posted!.indexOf('{')))).toMatchObject({
      name: 'Camera',
      icon: 'climate',
      brand: 'other',
    })
    wrapper.unmount()
  })

  it('sends the learned button whole when the climate is another brand', async () => {
    const calls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') calls.push(`${method} ${path} ${String(init?.body ?? '')}`)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes')) return ok([{ ...remote, brand: 'other', target_c: 20 }])
        if (path.endsWith('/codes') && method === 'GET') {
          return ok([{ id: 'up', remote_id: 'rem', name: 'up', frame_hex: mideaSample(23) }])
        }
        if (path.includes('/send')) return ok({})
        if (path === '/api/sensors') return ok([])
        if (path === '/api/follow-me' || path === '/api/follow-me/status') return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.get('.lcd-target').text()).toBe('20°'))
    await wrapper.get('[aria-label="Aumenta"]').trigger('click')
    await flushPromises()

    expect(calls.some((call) => call.startsWith('POST /api/codes/up/send'))).toBe(true)
    expect(calls.some((call) => call.includes('/api/devices/dev/send'))).toBe(false)
    wrapper.unmount()
  })

  it('deletes the open climate after confirmation and keeps the brand off the remote', async () => {
    const calls: string[] = []
    let climates: Array<typeof remote & { brand: 'midea' | 'other' }> = [{ ...remote, brand: 'midea' }]
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method !== 'GET') calls.push(`${method} ${path} ${String(init?.body ?? '')}`)
        if (path === '/api/devices') return ok([device])
        if (path.endsWith('/remotes/rem') && method === 'DELETE') {
          climates = []
          return { ok: true, status: 204, json: async () => ({}) }
        }
        if (path.endsWith('/remotes')) return ok(climates)
        if (path.endsWith('/codes')) return ok([])
        if (path === '/api/sensors') return ok([])
        if (path === '/api/follow-me' || path === '/api/follow-me/status') return ok([])
        return ok([])
      }),
    )

    const wrapper = mount(RemotesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.find('[data-action="delete-remote"]').exists()).toBe(true))
    expect(wrapper.find('[data-action="brand-midea"]').exists()).toBe(false)
    expect(wrapper.find('[data-action="brand-other"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Midea / Arca')

    await wrapper.get('[data-action="delete-remote"]').trigger('click')
    expect(wrapper.get('[data-action="delete-remote"]').text()).toBe('Conferma')
    await wrapper.get('[data-action="delete-remote"]').trigger('click')
    await flushPromises()

    expect(calls.some((call) => call.startsWith('DELETE /api/remotes/rem'))).toBe(true)
    expect(wrapper.text()).toContain('Nessun condizionatore su questo RM')
    wrapper.unmount()
  })
})
