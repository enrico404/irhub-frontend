import { describe, expect, it } from 'vitest'

import type { EventRow } from './api'
import { EMPTY_NAMES, describeEvent, eventValues } from './eventText'
import { messages } from './i18n'

const NAMES = {
  devices: [{ id: 'dev', name: 'Universal Remote', ip: '1.1.1.1', mac: 'aa', model: 'rm4_mini', auth_state: 'ok' }],
  sensors: [{ id: 'sen', name: 'Sensore Sala', adapter_type: 'tapo' }],
  remotes: [{ id: 'rem', device_id: 'dev', name: 'Condizionatore', icon: 'climate' }],
}

const MESSAGES: Record<string, string> = {
  'log.events.sensor.reading': '{sensor}: {temp} °C',
  'log.events.follow.sent': 'Segnale silenzioso di Segui: {temp} °C',
  'log.events.routine.ran': 'Programmazione eseguita: {name}',
  'log.events.send.ok': 'Inviato: {name}',
}

function translate(key: string, values: Record<string, string | number>): string {
  const template = MESSAGES[key] ?? key
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => String(values[name] ?? ''))
}

const has = (key: string): boolean => key in MESSAGES

function row(overrides: Partial<EventRow> = {}): EventRow {
  return {
    id: 'e1',
    logged_at: new Date(2026, 11, 3, 12, 4).toISOString(),
    level: 'INFO',
    category: 'sensor',
    message: 'sensor.reading',
    data: {},
    ...overrides,
  }
}

describe('eventText', () => {
  it('puts the real sensor and device names into the sentence', () => {
    const event = row({ data: { sensor_id: 'sen', temperature_c: 20.44 } })
    expect(describeEvent(event, NAMES, translate, has)).toBe('Sensore Sala: 20,4 °C')
  })

  it('resolves a remote name and an unknown id honestly', () => {
    expect(eventValues(row({ data: { remote_id: 'rem' } }), NAMES).remote).toBe('Condizionatore')
    expect(eventValues(row({ data: { remote_id: 'gone' } }), NAMES).remote).toBe('sconosciuto')
    expect(eventValues(row({ data: { device_id: 'dev' } }), NAMES).remote).toBe('Universal Remote')
    expect(eventValues(row(), EMPTY_NAMES).device).toBe('—')
  })

  it('names the device a silent follow signal was sent to', () => {
    const event = row({
      message: 'follow.sent',
      data: { remote_id: 'rem', device_id: 'dev', temperature_c: 21.2 },
    })
    const phrase = describeEvent(
      event,
      { ...NAMES, remotes: [] },
      (key, values) => {
        const template = key.split('.').reduce<unknown>((node, part) => {
          if (node && typeof node === 'object' && part in node) return (node as Record<string, unknown>)[part]
          return undefined
        }, messages.it)
        const text = typeof template === 'string' ? template : key
        return text.replace(/\{(\w+)\}/g, (_match, name: string) => String(values[name] ?? ''))
      },
      (key) => key.startsWith('log.events.'),
    )
    expect(phrase).toBe('Segnale silenzioso di Segui a Universal Remote: 21,2 °C')
  })

  it('names the climate an infrared signal was sent to', () => {
    const event = row({
      message: 'send.ok',
      data: { remote_id: 'rem', device_id: 'dev', name: 'clima 24' },
    })
    const phrase = describeEvent(
      event,
      NAMES,
      (key, values) => {
        const template = key.split('.').reduce<unknown>((node, part) => {
          if (node && typeof node === 'object' && part in node) return (node as Record<string, unknown>)[part]
          return undefined
        }, messages.it)
        const text = typeof template === 'string' ? template : key
        return text.replace(/\{(\w+)\}/g, (_match, name: string) => String(values[name] ?? ''))
      },
      (key) => key.startsWith('log.events.'),
    )
    expect(phrase).toBe('Inviato a Condizionatore: clima 24')
  })

  it('reads a routine event by its name instead of showing the raw key', () => {
    const event = row({ category: 'routine', message: 'routine.ran', data: { name: 'Mattina' } })
    expect(describeEvent(event, NAMES, translate, has)).toBe('Programmazione eseguita: Mattina')
  })

  it('shows the raw event name when there is no translation yet', () => {
    const event = row({ message: 'learn.started' })
    expect(describeEvent(event, NAMES, translate, has)).toBe('learn.started')
  })

  it('never prints undefined for a missing field', () => {
    const event = row({ message: 'send.ok', data: {} })
    expect(describeEvent(event, NAMES, translate, has)).toBe('Inviato: tasto')
  })
})
