import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it } from 'vitest'
import { createMemoryHistory } from 'vue-router'

import { createAppI18n } from '../i18n'
import { createAppRouter } from '../router'
import SettingsView from './SettingsView.vue'

function mountSettings() {
  return mount(SettingsView, {
    global: {
      plugins: [createAppI18n(), createPinia(), createAppRouter(createMemoryHistory())],
    },
  })
}

afterEach(() => {
  localStorage.clear()
})

describe('SettingsView', () => {
  it('keeps the access token on this phone', async () => {
    const wrapper = mountSettings()

    await wrapper.get('input[name="access-token"]').setValue('segreto')
    await wrapper.get('form').trigger('submit')

    expect(localStorage.getItem('irhub.token')).toBe('segreto')
    expect(wrapper.text()).toContain('Salvata su questo telefono.')
  })
})
