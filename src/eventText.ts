import type { Device, EventRow, Remote, Sensor } from './api'

/** What an event needs to be readable in plain Italian. */
export interface EventNames {
  devices: Device[]
  sensors: Sensor[]
  remotes: Remote[]
}

export const EMPTY_NAMES: EventNames = { devices: [], sensors: [], remotes: [] }

/**
 * How many events the home page shows. Fifteen rows cover a morning of heat
 * commands without turning the page into the log screen.
 */
export const RECENT_EVENTS = 15

function named(id: unknown, rows: { id: string; name: string }[]): string {
  if (typeof id !== 'string' || !id) return '—'
  return rows.find((item) => item.id === id)?.name ?? 'sconosciuto'
}

/** The air conditioner the signal went to, or the Broadlink when no climate is linked. */
function climateName(data: Record<string, unknown>, names: EventNames): string {
  if (typeof data.remote_id === 'string' && data.remote_id) return named(data.remote_id, names.remotes)
  return named(data.device_id, names.devices)
}

function temperature(value: unknown): string {
  if (typeof value !== 'number') return '—'
  return value.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

/** The values an event phrase may need, tolerant of missing fields. */
export function eventValues(event: EventRow, names: EventNames): Record<string, string | number> {
  const data = event.data ?? {}
  return {
    sensor: named(data.sensor_id, names.sensors),
    device: named(data.device_id, names.devices),
    remote: climateName(data, names),
    temp: temperature(data.temperature_c),
    sensorTemp: temperature(data.sensor_c),
    name: typeof data.name === 'string' && data.name ? data.name : 'tasto',
  }
}

/** A sentence a person reads, falling back to the raw name when nothing matches. */
export function describeEvent(
  event: EventRow,
  names: EventNames,
  translate: (key: string, values: Record<string, string | number>) => string,
  has: (key: string) => boolean,
): string {
  const key = `log.events.${event.message}`
  if (!has(key)) return event.message
  return translate(key, eventValues(event, names))
}
