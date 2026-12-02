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
      vi.fn().mockResolvedValue({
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
  })
})
