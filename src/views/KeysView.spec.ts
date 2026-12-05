import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAppI18n } from '../i18n'
import KeysView from './KeysView.vue'

const device = {
  id: 'dev',
  name: 'Sala',
  ip: '192.168.1.20',
  mac: 'aa:bb:cc:dd:ee:ff',
  model: 'rm4_mini',
  auth_state: 'authenticated',
}

const remote = { id: 'rem', device_id: 'dev', name: 'TV', icon: 'remote' }

function ok(body: unknown) {
  return { ok: true, status: 200, json: async () => body }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('KeysView', () => {
  it('renames a remote that already has buttons', async () => {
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
        if (path.endsWith('/codes')) return ok([{ id: 'up', remote_id: 'rem', name: 'volume', frame_hex: 'aa' }])
        return ok([])
      }),
    )

    const wrapper = mount(KeysView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.find('[data-action="rename-remote"]').exists()).toBe(true))
    await wrapper.get('[data-action="rename-remote"]').trigger('click')
    const input = wrapper.get('input[name="remote-name"]')
    expect((input.element as HTMLInputElement).value).toBe('TV')
    await input.setValue('  Decoder  ')
    const form = wrapper.findAll('form').find((item) => item.find('input[name="remote-name"]').exists())
    expect(form).toBeTruthy()
    await form!.trigger('submit')
    await flushPromises()

    expect(patches).toHaveLength(1)
    expect(patches[0]?.path).toBe('/api/remotes/rem')
    expect(JSON.parse(patches[0]?.body ?? '{}')).toMatchObject({ name: 'Decoder', clear_sensor: false })
    expect(wrapper.text()).toContain('Decoder')
    expect(wrapper.find('input[name="remote-name"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renames the broadlink that sends the remote', async () => {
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
        return ok([])
      }),
    )

    const wrapper = mount(KeysView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.find('[data-action="rename-device"]').exists()).toBe(true))
    await wrapper.get('[data-action="rename-device"]').trigger('click')
    await wrapper.get('input[name="device-name"]').setValue('  Ingresso  ')
    const form = wrapper.findAll('form').find((item) => item.find('input[name="device-name"]').exists())
    expect(form).toBeTruthy()
    await form!.trigger('submit')
    await flushPromises()

    expect(patches).toHaveLength(1)
    expect(patches[0]?.path).toBe('/api/devices/dev')
    expect(JSON.parse(patches[0]?.body ?? '{}')).toEqual({ name: 'Ingresso' })
    expect(wrapper.text()).toContain('Ingresso')
    expect(wrapper.find('input[name="device-name"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
