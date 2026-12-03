import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'

import { createAppI18n } from '../i18n'
import InstallGuide from './InstallGuide.vue'

function mountGuide(userAgent: string) {
  return mount(InstallGuide, {
    props: { userAgent },
    global: { plugins: [createAppI18n()] },
  })
}

describe('InstallGuide', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  it('shows only the iPhone steps', () => {
    const guide = mountGuide('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)').get(
      '[data-testid="install-guide"]',
    )

    expect(guide.attributes('data-platform')).toBe('ios')
    expect(guide.text()).toContain('tre lineette')
    expect(guide.text()).toContain('Aggiungi alla schermata Home')
    expect(guide.text()).toContain('Apri come app web')
    expect(guide.text()).not.toContain('Installa app')
    expect(guide.text()).not.toContain('menu Start')
  })

  it('shows only the Android steps', () => {
    const guide = mountGuide('Mozilla/5.0 (Linux; Android 14; Pixel 8)').get(
      '[data-testid="install-guide"]',
    )

    expect(guide.attributes('data-platform')).toBe('android')
    expect(guide.text()).toContain('Aggiungi a schermata Home')
    expect(guide.text()).not.toContain('Safari')
    expect(guide.text()).not.toContain('menu Start')
  })

  it('shows only the Windows steps', () => {
    const guide = mountGuide('Mozilla/5.0 (Windows NT 10.0; Win64; x64)').get(
      '[data-testid="install-guide"]',
    )

    expect(guide.attributes('data-platform')).toBe('windows')
    expect(guide.text()).toContain('Nel menu Start')
    expect(guide.text()).toContain('Installa IRHub')
    expect(guide.text()).not.toContain('Safari')
    expect(guide.text()).not.toContain('schermata Home')
  })

  it('can be closed and opened again from the button', async () => {
    const wrapper = mountGuide('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)')

    await wrapper.get('button.btn-ghost').trigger('click')
    expect(wrapper.find('[data-testid="install-guide"]').exists()).toBe(false)

    await wrapper.get('button.install-chip').trigger('click')
    expect(wrapper.get('[data-testid="install-guide"]').text()).toContain('tre lineette')
  })

  it('does not appear on a Mac', () => {
    const wrapper = mountGuide('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')

    expect(wrapper.find('[data-testid="install-guide"]').exists()).toBe(false)
    expect(wrapper.find('button.install-chip').exists()).toBe(false)
  })
})
