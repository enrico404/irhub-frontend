import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAppI18n } from '../i18n'
import DevicesView from './DevicesView.vue'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('DevicesView', () => {
  it('lists a saved device', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/api/sensors')) {
          return { ok: true, status: 200, json: async () => [] }
        }
        return {
          ok: true,
          status: 200,
          json: async () => [
            {
              id: 'room',
              name: 'Soggiorno',
              ip: '192.168.1.20',
              mac: 'aa:bb:cc:dd:ee:ff',
              model: 'rm4_mini',
              auth_state: 'authenticated',
            },
          ],
        }
      }),
    )

    const wrapper = mount(DevicesView, { global: { plugins: [createAppI18n()] } })
    await flushPromises()

    expect(wrapper.text()).toContain('Soggiorno')
    expect(wrapper.text()).toContain('192.168.1.20')
  })

  it('shows the empty state', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [],
      }),
    )

    const wrapper = mount(DevicesView, { global: { plugins: [createAppI18n()] } })
    await flushPromises()

    expect(wrapper.get('[data-testid="devices-empty"]').text()).toContain('Niente da mostrare')
    expect(wrapper.get('[data-testid="sensors-empty"]').text()).toContain('Nessun sensore')
  })

  it('adds a BroadLink found on the network without typing its address', async () => {
    const devices: unknown[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).includes('/discover')) {
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                ip: '192.168.1.20',
                mac: 'aa:bb:cc:dd:ee:ff',
                model: 'rm4_mini',
                name: 'Soggiorno',
                locked: false,
              },
            ],
          }
        }
        if (String(url).includes('/api/sensors')) {
          return { ok: true, status: 200, json: async () => [] }
        }
        if (init?.method === 'POST') {
          const body = JSON.parse(String(init.body)) as { ip: string; name: string }
          devices.push({
            id: 'room',
            name: body.name,
            ip: body.ip,
            mac: 'aa:bb:cc:dd:ee:ff',
            model: 'rm4_mini',
            auth_state: 'authenticated',
          })
          return { ok: true, status: 201, json: async () => devices[0] }
        }
        return { ok: true, status: 200, json: async () => devices.map((item) => ({ ...(item as object) })) }
      }),
    )

    const wrapper = mount(DevicesView, { global: { plugins: [createAppI18n()] } })
    await flushPromises()
    await wrapper.get('button.btn-primary').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('192.168.1.20')
    const name = wrapper.get('input').element as HTMLInputElement
    expect(name.value).toBe('Soggiorno')
    await wrapper.get('form.found-add').trigger('submit')
    await flushPromises()

    expect(devices).toEqual([
      expect.objectContaining({ ip: '192.168.1.20', name: 'Soggiorno' }),
    ])
    expect(wrapper.text()).toContain('Già aggiunto')
  })

  it('sends the home Wi-Fi password once and clears it from the screen', async () => {
    const bodies: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.body) bodies.push(String(init.body))
        return { ok: true, status: 200, json: async () => [] }
      }),
    )

    const wrapper = mount(DevicesView, { global: { plugins: [createAppI18n()] } })
    await flushPromises()
    await wrapper.get('input[name="home-ssid"]').setValue('Casa')
    await wrapper.get('input[name="home-wifi-password"]').setValue('segretissima')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(bodies.some((body) => body.includes('segretissima'))).toBe(true)
    expect(wrapper.text()).not.toContain('segretissima')
    expect((wrapper.get('input[name="home-wifi-password"]').element as HTMLInputElement).value).toBe('')
    expect(wrapper.text()).toContain('Ricollega questo computer')
  })

  it('renames a saved broadlink', async () => {
    const patches: { path: string; body: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method === 'PATCH') {
          patches.push({ path, body: String(init?.body ?? '') })
          const body = JSON.parse(String(init?.body ?? '{}')) as { name?: string }
          return {
            ok: true,
            status: 200,
            json: async () => ({
              id: 'room',
              name: body.name,
              ip: '192.168.1.20',
              mac: 'aa:bb:cc:dd:ee:ff',
              model: 'rm4_mini',
              auth_state: 'authenticated',
            }),
          }
        }
        if (path === '/api/devices' && method === 'GET') {
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                id: 'room',
                name: 'Soggiorno',
                ip: '192.168.1.20',
                mac: 'aa:bb:cc:dd:ee:ff',
                model: 'rm4_mini',
                auth_state: 'authenticated',
              },
            ],
          }
        }
        return { ok: true, status: 200, json: async () => [] }
      }),
    )

    const wrapper = mount(DevicesView, { global: { plugins: [createAppI18n()] } })
    await flushPromises()
    await wrapper.get('[data-action="rename-device"]').trigger('click')
    await wrapper.get('input[name="device-rename"]').setValue('  Camera  ')
    const form = wrapper.findAll('form').find((item) => item.find('input[name="device-rename"]').exists())
    expect(form).toBeTruthy()
    await form!.trigger('submit')
    await flushPromises()

    expect(patches).toHaveLength(1)
    expect(patches[0]?.path).toBe('/api/devices/room')
    expect(JSON.parse(patches[0]?.body ?? '{}')).toEqual({ name: 'Camera' })
    expect(wrapper.text()).toContain('Camera')
    expect(wrapper.find('input[name="device-rename"]').exists()).toBe(false)
  })

  it('lists sensors and renames one', async () => {
    const patches: { path: string; body: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url)
        const method = init?.method ?? 'GET'
        if (method === 'PATCH') {
          patches.push({ path, body: String(init?.body ?? '') })
          const body = JSON.parse(String(init?.body ?? '{}')) as { name?: string }
          return {
            ok: true,
            status: 200,
            json: async () => ({
              id: 'room-sensor',
              name: body.name,
              adapter_type: 'tapo',
              config: { host: '192.168.1.84' },
            }),
          }
        }
        if (path === '/api/sensors') {
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                id: 'room-sensor',
                name: 'Soggiorno',
                adapter_type: 'tapo',
                config: { host: '192.168.1.84', password_set: true },
                temperature_c: 21.4,
              },
            ],
          }
        }
        return { ok: true, status: 200, json: async () => [] }
      }),
    )

    const wrapper = mount(DevicesView, { global: { plugins: [createAppI18n()] } })
    await flushPromises()

    expect(wrapper.get('[data-testid="devices-empty"]').text()).toContain('Niente da mostrare')
    const sensor = wrapper.findAll('.card').find((item) => item.text().includes('Soggiorno'))
    expect(sensor?.text()).toContain('Tapo · 192.168.1.84')
    expect(sensor?.get('[data-testid="sensor-temp"]').text()).toBe('21,4°')
    expect(sensor?.text()).not.toContain('password')
    await wrapper.get('[data-action="rename-sensor"]').trigger('click')
    await wrapper.get('input[name="sensor-rename"]').setValue('  Camera  ')
    const form = wrapper.findAll('form').find((item) => item.find('input[name="sensor-rename"]').exists())
    expect(form).toBeTruthy()
    await form!.trigger('submit')
    await flushPromises()

    expect(patches).toHaveLength(1)
    expect(patches[0]?.path).toBe('/api/sensors/room-sensor')
    expect(JSON.parse(patches[0]?.body ?? '{}')).toEqual({ name: 'Camera' })
    expect(wrapper.text()).toContain('Camera')
    expect(wrapper.find('input[name="sensor-rename"]').exists()).toBe(false)
  })
})
