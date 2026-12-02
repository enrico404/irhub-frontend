const TOKEN_KEY = 'irhub.token'

export class ApiError extends Error {
  readonly status: number
  readonly translationKey: string

  constructor(status: number, translationKey: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.translationKey = translationKey
  }
}

export interface Device {
  id: string
  name: string
  ip: string
  mac: string
  model: string
  auth_state: string
}

export interface DiscoveredDevice {
  ip: string
  mac: string
  model: string
  name: string
  locked: boolean
}

export interface Remote {
  id: string
  device_id: string
  name: string
}

export interface Code {
  id: string
  remote_id: string
  name: string
}

export interface Sensor {
  id: string
  name: string
  adapter_type: string
}

export interface Routine {
  id: string
  name: string
  enabled: boolean
  timezone: string
}

export interface FollowProfile {
  id: string
  name: string
  device_id: string
  sensor_id: string
  mode: string
  enabled: boolean
}

export interface FollowStatus {
  profile_id: string
  state: string
  detail: string | null
}

export interface EventRow {
  id: string
  logged_at: string
  level: string
  category: string
  message: string
}

export function readToken(): string {
  return localStorage.getItem(TOKEN_KEY) ?? ''
}

export function writeToken(value: string): void {
  const token = value.trim()
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = readToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body !== undefined) headers.set('Content-Type', 'application/json')
  const response = await fetch(path, { ...init, headers })
  if (!response.ok) {
    let translationKey = 'errors.generic'
    let message = ''
    try {
      const body = (await response.json()) as { translation_key?: unknown; message?: unknown }
      if (typeof body.translation_key === 'string') translationKey = body.translation_key
      if (typeof body.message === 'string') message = body.message
    } catch {
      translationKey = 'errors.generic'
    }
    throw new ApiError(response.status, translationKey, message)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export function fetchHealth(): Promise<{ status?: unknown }> {
  return request('/api/health')
}

export function listDevices(): Promise<Device[]> {
  return request('/api/devices')
}

export function discoverDevices(): Promise<DiscoveredDevice[]> {
  return request('/api/devices/discover', { method: 'POST', body: JSON.stringify({ timeout: 5 }) })
}

export function createDevice(ip: string, name: string): Promise<Device> {
  return request('/api/devices', { method: 'POST', body: JSON.stringify({ ip, name }) })
}

export function testDevice(id: string): Promise<{ online: boolean }> {
  return request(`/api/devices/${id}/test`, { method: 'POST' })
}

export function deleteDevice(id: string): Promise<void> {
  return request(`/api/devices/${id}`, { method: 'DELETE' })
}

export function listRemotes(deviceId: string): Promise<Remote[]> {
  return request(`/api/devices/${deviceId}/remotes`)
}

export function createRemote(deviceId: string, name: string): Promise<Remote> {
  return request(`/api/devices/${deviceId}/remotes`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
}

export function listCodes(remoteId: string): Promise<Code[]> {
  return request(`/api/remotes/${remoteId}/codes`)
}

export function learnCode(remoteId: string, name: string): Promise<Code> {
  return request(`/api/remotes/${remoteId}/learn`, {
    method: 'POST',
    body: JSON.stringify({ name, timeout: 30 }),
  })
}

export function sendCode(codeId: string): Promise<void> {
  return request(`/api/codes/${codeId}/send`, { method: 'POST' })
}

export function listRoutines(): Promise<Routine[]> {
  return request('/api/routines')
}

export function createRoutine(input: {
  name: string
  hour: number
  minute: number
  weekdays: number[]
  codeId: string
}): Promise<Routine> {
  return request('/api/routines', {
    method: 'POST',
    body: JSON.stringify({
      name: input.name,
      timezone: 'Europe/Rome',
      missed_policy: 'skip',
      triggers: [{ weekdays: input.weekdays, hour: input.hour, minute: input.minute }],
      steps: [{ type: 'send_code', params: { code_id: input.codeId } }],
    }),
  })
}

export function deleteRoutine(id: string): Promise<void> {
  return request(`/api/routines/${id}`, { method: 'DELETE' })
}

export function listSensors(): Promise<Sensor[]> {
  return request('/api/sensors')
}

export function createManualSensor(name: string): Promise<Sensor> {
  return request('/api/sensors', {
    method: 'POST',
    body: JSON.stringify({ name, adapter_type: 'manual', config: {} }),
  })
}

export function pushReading(sensorId: string, temperatureC: number): Promise<unknown> {
  return request(`/api/sensors/${sensorId}/readings`, {
    method: 'POST',
    body: JSON.stringify({ temperature_c: temperatureC }),
  })
}

export function createLookupCodec(name: string, temperatureC: number, frameHex: string): Promise<{ id: string }> {
  return request('/api/codecs', {
    method: 'POST',
    body: JSON.stringify({
      name,
      type: 'lookup_table',
      config: { tolerance_c: 0.5, rows: [{ temperature_c: temperatureC, frame_hex: frameHex }] },
    }),
  })
}

export function listProfiles(): Promise<FollowProfile[]> {
  return request('/api/follow-me')
}

export function createProfile(input: {
  name: string
  deviceId: string
  sensorId: string
  codecId: string
}): Promise<FollowProfile> {
  return request('/api/follow-me', {
    method: 'POST',
    body: JSON.stringify({
      name: input.name,
      device_id: input.deviceId,
      sensor_id: input.sensorId,
      codec_id: input.codecId,
      mode: 'dry_run',
      enabled: false,
    }),
  })
}

export function setProfileEnabled(id: string, enabled: boolean): Promise<FollowProfile> {
  return request(`/api/follow-me/${id}/${enabled ? 'enable' : 'disable'}`, { method: 'POST' })
}

export function followStatus(): Promise<FollowStatus[]> {
  return request('/api/follow-me/status')
}

export function listEvents(): Promise<EventRow[]> {
  return request('/api/events')
}
