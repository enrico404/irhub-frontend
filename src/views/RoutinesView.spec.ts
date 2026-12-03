import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAppI18n } from '../i18n'
import { mideaSample } from '../midea'
import RoutinesView from './RoutinesView.vue'

const device = {
  id: 'dev',
  name: 'Soggiorno',
  ip: '192.168.1.20',
  mac: 'aa:bb:cc:dd:ee:ff',
  model: 'rm4_mini',
  auth_state: 'authenticated',
}

const remote = { id: 'rem', device_id: 'dev', name: 'Condizionatore', icon: 'climate' }

const codes = [
  { id: 'p1', remote_id: 'rem', name: 'power', frame_hex: mideaSample(22) },
  { id: 'p2', remote_id: 'rem', name: 'off', frame_hex: 'aa' },
]

function ok(body: unknown, status = 200) {
  return { ok: true, status, json: async () => body }
}

function routine(overrides: Record<string, unknown> = {}) {
  return {
    id: 'r1',
    name: 'Sera',
    enabled: true,
    timezone: 'Europe/Rome',
    triggers: [{ id: 't1', weekdays: [0], hour: 21, minute: 30 }],
    steps: [{ position: 0, type: 'send_code_name', params: { remote_id: 'rem', name: 'off' } }],
    next_run_at: null,
    recent_runs: [],
    ...overrides,
  }
}

function world(extra: (path: string, init?: RequestInit) => unknown | undefined = () => undefined) {
  const calls: { method: string; path: string; body?: Record<string, unknown> }[] = []
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = String(url)
    const method = init?.method ?? 'GET'
    if (method !== 'GET') {
      calls.push({
        method,
        path,
        body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined,
      })
    }
    const custom = extra(path, init)
    if (custom !== undefined) return custom
    if (path === '/api/devices') return ok([device])
    if (path === '/api/remotes/rem/codes') return ok(codes)
    if (path === '/api/devices/dev/remotes') return ok([remote])
    if (path === '/api/follow-me') return ok([])
    if (path === '/api/routines' && method === 'GET') return ok([])
    if (path === '/api/routines' && method === 'POST') return ok(routine(), 201)
    return ok([])
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}

function button(wrapper: ReturnType<typeof mount>, label: string) {
  return wrapper.findAll('button').find((item) => item.text() === label)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('RoutinesView', () => {
  it('saves two times and a climate action with the degrees', async () => {
    const calls = world()
    const wrapper = mount(RoutinesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Nessuna programmazione'))

    await wrapper.get('input').setValue('Mattina')
    await wrapper.get('input[type="time"]').setValue('19:00')
    const addTime = button(wrapper, 'Aggiungi')
    expect(addTime).toBeTruthy()
    await addTime!.trigger('click')

    const climate = button(wrapper, '+ Clima')
    expect(climate).toBeTruthy()
    await climate!.trigger('click')

    const rows = wrapper.findAll('fieldset.action-row')
    expect(rows).toHaveLength(2)
    await rows[0]!.get('[aria-label="Togli azione"]').trigger('click')
    await flushPromises()

    const last = wrapper.get('fieldset.action-row')
    await last.get('select').setValue('climate')
    const selects = last.findAll('select')
    await selects[1]!.setValue('rem')

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const posted = calls.find((call) => call.method === 'POST' && call.path === '/api/routines')
    expect(posted?.body).toMatchObject({
      name: 'Mattina',
      triggers: [
        { weekdays: [0, 1, 2, 3, 4], hour: 7, minute: 0 },
        { weekdays: [0, 1, 2, 3, 4], hour: 19, minute: 0 },
      ],
      steps: [{ type: 'climate_temp', params: { remote_id: 'rem', temperature_c: 22 } }],
      missed_policy: 'skip',
    })
    wrapper.unmount()
  })

  it('sends a button by name and turns the routine off with a patch', async () => {
    const calls = world((path) => {
      if (path === '/api/routines' && calls.length === 0) return ok([routine()])
      return undefined
    })
    const wrapper = mount(RoutinesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Sera'))
    expect(wrapper.text()).toContain('21:30')
    expect(wrapper.text()).toContain('Condizionatore: off')

    await wrapper.get('[aria-label="Accesa o spenta: Sera"]').trigger('click')
    await flushPromises()

    const patched = calls.find((call) => call.method === 'PATCH')
    expect(patched?.path).toBe('/api/routines/r1')
    expect(patched?.body).toEqual({ enabled: false })
    wrapper.unmount()
  })

  it('keeps the degrees of the shortcut at 22 and says what to fix when nothing is learned', async () => {
    world((path) => (path === '/api/remotes/rem/codes' ? ok([]) : undefined))
    const wrapper = mount(RoutinesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Nessuna programmazione'))

    expect(wrapper.text()).toContain('Nessun condizionatore con gradi automatici')
    const shortcut = button(wrapper, 'Accendi il clima e attiva Segui')
    expect(shortcut?.attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })

  it('shows when a routine fires next and how the last runs went', async () => {
    const soon = new Date(Date.now() + 90 * 60_000).toISOString()
    world((path) =>
      path === '/api/routines'
        ? ok([
            routine({
              next_run_at: soon,
              recent_runs: [
                {
                  id: 'run1',
                  outcome: 'failed',
                  error_detail: 'device offline',
                  started_at: new Date(Date.now() - 3 * 3600_000).toISOString(),
                },
                {
                  id: 'run2',
                  outcome: 'success',
                  error_detail: null,
                  started_at: new Date(Date.now() - 27 * 3600_000).toISOString(),
                },
                {
                  id: 'run3',
                  outcome: 'skipped',
                  error_detail: null,
                  started_at: new Date(Date.now() - 51 * 3600_000).toISOString(),
                },
              ],
            }),
          ])
        : undefined,
    )
    const wrapper = mount(RoutinesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Sera'))

    expect(wrapper.get('[data-testid="next-up"]').text()).toContain('Sera')
    expect(wrapper.text()).toContain('Parte')
    expect(wrapper.text()).toContain('Fatto')
    expect(wrapper.text()).toContain('Non riuscita')
    expect(wrapper.text()).toContain('Saltata')
    expect(wrapper.get('.run-error').text()).toBe('device offline')
    wrapper.unmount()
  })

  it('hides an old error once a later run went through', async () => {
    world((path) =>
      path === '/api/routines'
        ? ok([
            routine({
              recent_runs: [
                {
                  id: 'run1',
                  outcome: 'success',
                  error_detail: null,
                  started_at: new Date(Date.now() - 3600_000).toISOString(),
                },
                {
                  id: 'run2',
                  outcome: 'failed',
                  error_detail: 'device offline',
                  started_at: new Date(Date.now() - 25 * 3600_000).toISOString(),
                },
              ],
            }),
          ])
        : undefined,
    )
    const wrapper = mount(RoutinesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Sera'))

    expect(wrapper.find('.run-error').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows the soonest enabled routine first and the switched-off ones last', async () => {
    const soon = new Date(Date.now() + 60 * 60_000).toISOString()
    const later = new Date(Date.now() + 5 * 3600_000).toISOString()
    world((path) =>
      path === '/api/routines'
        ? ok([
            routine({ id: 'off', name: 'Spenta', enabled: false, next_run_at: null }),
            routine({ id: 'late', name: 'Dopo', next_run_at: later }),
            routine({ id: 'soon', name: 'Prima', next_run_at: soon }),
          ])
        : undefined,
    )
    const wrapper = mount(RoutinesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Prima'))

    const order = wrapper
      .findAll('[data-testid^="routine-"]')
      .map((card) => card.get('.routine-name').text())
    expect(order).toEqual(['Prima', 'Dopo', 'Spenta'])
    expect(wrapper.get('[data-testid="next-up"]').text()).toContain('Prima')
    wrapper.unmount()
  })

  it('opens a saved routine in the composer and saves it with a put', async () => {
    const calls = world((path) => {
      if (path === '/api/routines' && calls.length === 0) return ok([routine()])
      if (path === '/api/routines/r1' && calls.some((call) => call.method === 'PUT')) {
        return ok(routine({ name: 'Notte' }))
      }
      return undefined
    })
    const wrapper = mount(RoutinesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Sera'))

    await button(wrapper, 'Cambia')!.trigger('click')
    await flushPromises()

    const nameInput = wrapper.get('[data-testid="composer"] input')
    expect((nameInput.element as HTMLInputElement).value).toBe('Sera')
    expect(wrapper.text()).toContain('Modifica programmazione')

    await nameInput.setValue('Notte')
    await wrapper.get('[data-testid="composer"]').trigger('submit')
    await flushPromises()

    const put = calls.find((call) => call.method === 'PUT')
    expect(put?.path).toBe('/api/routines/r1')
    expect(put?.body).toMatchObject({
      name: 'Notte',
      triggers: [{ weekdays: [0], hour: 21, minute: 30 }],
      steps: [{ type: 'send_code_name', params: { remote_id: 'rem', name: 'off' } }],
    })
    wrapper.unmount()
  })

  it('says what is missing instead of saving a routine that does nothing', async () => {
    world()
    const wrapper = mount(RoutinesView, { global: { plugins: [createAppI18n()] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Nessuna programmazione'))

    // Days cleared: the save must stop and say so.
    await wrapper.get('input').setValue('Vuota')
    for (let press = 0; press < 5; press += 1) {
      await wrapper.get('button[aria-pressed="true"]').trigger('click')
    }
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Scegli almeno un giorno')
    wrapper.unmount()
  })
})
