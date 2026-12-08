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
  icon: string
  sensor_id?: string | null
  target_c?: number
  fan_level?: string
  power?: 'on' | 'off' | 'unknown'
  brand?: 'midea' | 'other'
}

export interface Code {
  id: string
  remote_id: string
  name: string
  frame_hex: string
}

export interface Sensor {
  id: string
  name: string
  adapter_type: string
  config?: Record<string, unknown>
  temperature_c?: number | null
}

export interface Reading {
  id: string
  sensor_id: string
  temperature_c: number
  humidity_pct: number | null
  recorded_at: string
}

export interface TapoChild {
  child_id: string
  name: string
  model: string
  temperature_c: number | null
  humidity_pct: number | null
}

export interface RoutineTrigger {
  id?: string
  weekdays: number[]
  hour: number
  minute: number
  steps: RoutineStep[]
}

export interface RoutineStep {
  position?: number
  type: string
  params: Record<string, unknown>
}

/** A time and the actions it sends: the beginning and the end differ. */
export interface TriggerInput {
  weekdays: number[]
  hour: number
  minute: number
  steps: { type: string; params: Record<string, unknown> }[]
}

export interface RoutineRun {
  id: string
  outcome: string
  error_detail: string | null
  started_at: string
}

export interface Routine {
  id: string
  name: string
  enabled: boolean
  timezone: string
  missed_policy?: string
  recover_within_minutes?: number | null
  triggers: RoutineTrigger[]
  next_run_at: string | null
  recent_runs: RoutineRun[]
}

export interface FollowProfile {
  id: string
  name: string
  device_id: string
  sensor_id: string
  mode: string
  enabled: boolean
  remote_id?: string | null
}

export interface FollowStatus {
  profile_id: string
  state: string
  detail: string | null
  health?: string
  sensor_c?: number | null
  reported_c?: number | null
  sent_at?: string | null
  activated_at?: string | null
}

export interface EventRow {
  id: string
  logged_at: string
  level: string
  category: string
  message: string
  data?: Record<string, unknown>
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

export function updateDevice(id: string, name: string): Promise<Device> {
  return request(`/api/devices/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) })
}

export function provisionWifi(ssid: string, password: string, security: number): Promise<{ accepted: boolean }> {
  return request('/api/devices/provision-wifi', {
    method: 'POST',
    body: JSON.stringify({ ssid, password, security }),
  })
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

/** Every climate command, so a log line can name the air conditioner it reached. */
export async function listClimateRemotes(deviceIds: string[]): Promise<Remote[]> {
  const groups = await Promise.all(
    deviceIds.map(async (id) => {
      try {
        const rows = await listRemotes(id)
        return Array.isArray(rows) ? rows : []
      } catch {
        return []
      }
    }),
  )
  return groups.flat()
}

export function createRemote(
  deviceId: string,
  name: string,
  icon = 'remote',
  brand?: 'midea' | 'other',
): Promise<Remote> {
  return request(`/api/devices/${deviceId}/remotes`, {
    method: 'POST',
    body: JSON.stringify({ name, icon, ...(brand ? { brand } : {}) }),
  })
}

export function updateRemote(
  id: string,
  patch: {
    name?: string
    sensorId?: string | null
    targetC?: number
    fanLevel?: string
    brand?: 'midea' | 'other'
  },
): Promise<Remote> {
  return request(`/api/remotes/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      name: patch.name ?? null,
      sensor_id: patch.sensorId && patch.sensorId.length > 0 ? patch.sensorId : null,
      clear_sensor: patch.sensorId === null || patch.sensorId === '',
      target_c: patch.targetC ?? null,
      fan_level: patch.fanLevel ?? null,
      ...(patch.brand ? { brand: patch.brand } : {}),
    }),
  })
}

export function deleteRemote(id: string): Promise<void> {
  return request(`/api/remotes/${id}`, { method: 'DELETE' })
}

export function cloneRemote(
  id: string,
  input: { name: string; deviceId: string; sensorId: string },
): Promise<Remote & { follow_profile_id?: string | null }> {
  return request(`/api/remotes/${id}/clone`, {
    method: 'POST',
    body: JSON.stringify({
      name: input.name,
      device_id: input.deviceId,
      sensor_id: input.sensorId,
    }),
  })
}

export function listCodes(remoteId: string): Promise<Code[]> {
  return request(`/api/remotes/${remoteId}/codes`)
}

export function learnCode(remoteId: string, name: string): Promise<Code> {
  return request(`/api/remotes/${remoteId}/learn`, {
    method: 'POST',
    body: JSON.stringify({ name, timeout: 60 }),
  })
}

export function cancelLearn(remoteId: string): Promise<void> {
  return request(`/api/remotes/${remoteId}/learn/cancel`, { method: 'POST' })
}

export function sendCode(codeId: string): Promise<void> {
  return request(`/api/codes/${codeId}/send`, { method: 'POST' })
}

export function sendRaw(
  deviceId: string,
  frameHex: string,
  remote?: { id: string; name: string },
): Promise<void> {
  return request(`/api/devices/${deviceId}/send`, {
    method: 'POST',
    body: JSON.stringify({
      frame_hex: frameHex,
      remote_id: remote?.id ?? null,
      name: remote?.name ?? null,
    }),
  })
}

export function deleteCode(codeId: string): Promise<void> {
  return request(`/api/codes/${codeId}`, { method: 'DELETE' })
}

export function listRoutines(): Promise<Routine[]> {
  return request('/api/routines')
}

export function createRoutine(input: {
  name: string
  triggers: TriggerInput[]
  recoverWithinMinutes?: number | null
}): Promise<Routine> {
  return request('/api/routines', {
    method: 'POST',
    body: JSON.stringify(routineBody(input)),
  })
}

export function replaceRoutine(
  id: string,
  input: {
    name: string
    triggers: TriggerInput[]
    recoverWithinMinutes?: number | null
  },
): Promise<Routine> {
  return request(`/api/routines/${id}`, {
    method: 'PUT',
    body: JSON.stringify(routineBody(input)),
  })
}

function routineBody(input: {
  name: string
  triggers: TriggerInput[]
  recoverWithinMinutes?: number | null
}): Record<string, unknown> {
  const recover = input.recoverWithinMinutes ?? null
  return {
    name: input.name,
    timezone: 'Europe/Rome',
    missed_policy: recover === null ? 'skip' : 'recover',
    recover_within_minutes: recover,
    triggers: input.triggers,
  }
}

export function setRoutineEnabled(id: string, enabled: boolean): Promise<Routine> {
  return request(`/api/routines/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  })
}

export function deleteRoutine(id: string): Promise<void> {
  return request(`/api/routines/${id}`, { method: 'DELETE' })
}

export function listSensors(): Promise<Sensor[]> {
  return request('/api/sensors')
}

export function updateSensor(id: string, name: string): Promise<Sensor> {
  return request(`/api/sensors/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) })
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
  mode?: 'live' | 'dry_run'
  enabled?: boolean
  intervalSeconds?: number
  activationCodeId?: string
  remoteId?: string
}): Promise<FollowProfile> {
  return request('/api/follow-me', {
    method: 'POST',
    body: JSON.stringify({
      name: input.name,
      device_id: input.deviceId,
      sensor_id: input.sensorId,
      codec_id: input.codecId,
      mode: input.mode ?? 'dry_run',
      enabled: input.enabled ?? false,
      interval_seconds: input.intervalSeconds ?? 60,
      activation_code_id: input.activationCodeId ?? null,
      remote_id: input.remoteId ?? null,
    }),
  })
}

export function activateFollow(id: string): Promise<FollowStatus> {
  return request(`/api/follow-me/${id}/activate`, { method: 'POST' })
}

export function deleteProfile(id: string): Promise<void> {
  return request(`/api/follow-me/${id}`, { method: 'DELETE' })
}

export function setProfileEnabled(id: string, enabled: boolean): Promise<FollowProfile> {
  return request(`/api/follow-me/${id}/${enabled ? 'enable' : 'disable'}`, { method: 'POST' })
}

export function followStatus(): Promise<FollowStatus[]> {
  return request('/api/follow-me/status')
}

export function createLookupTable(
  name: string,
  rows: { temperature_c: number; frame_hex: string }[],
): Promise<{ id: string }> {
  return request('/api/codecs', {
    method: 'POST',
    body: JSON.stringify({
      name,
      type: 'lookup_table',
      config: { tolerance_c: 1, rows },
    }),
  })
}

export function createMideaFollowMeCodec(
  name: string,
  tailByte = 0x6e,
): Promise<{ id: string }> {
  return request('/api/codecs', {
    method: 'POST',
    body: JSON.stringify({
      name,
      type: 'protocol',
      config: { protocol: 'midea_follow_me', tail_byte: tailByte },
    }),
  })
}

export interface TapoHub {
  ip: string
  mac: string
  model: string
  name: string
}

export function discoverTapoHubs(): Promise<TapoHub[]> {
  return request('/api/sensors/tapo/hubs', {
    method: 'POST',
    body: JSON.stringify({ timeout: 5 }),
  })
}

export interface TapoAccount {
  host: string
  username: string
  password_set: boolean
}

export function savedTapoAccount(): Promise<TapoAccount | null> {
  return request('/api/sensors/tapo/account')
}

export function discoverTapo(host: string, username: string, password = ''): Promise<TapoChild[]> {
  return request('/api/sensors/tapo', {
    method: 'POST',
    body: JSON.stringify({ host, username, password }),
  })
}

export function createTapoSensor(name: string, host: string, username: string, password: string, childId: string): Promise<Sensor> {
  return request('/api/sensors', {
    method: 'POST',
    body: JSON.stringify({
      name,
      adapter_type: 'tapo',
      config: { host, username, password, child_id: childId },
    }),
  })
}

export function pollSensor(sensorId: string): Promise<Reading> {
  return request(`/api/sensors/${sensorId}/poll`, { method: 'POST' })
}

export function listReadings(sensorId: string): Promise<Reading[]> {
  return request(`/api/sensors/${sensorId}/readings?hours=6`)
}

export function listEvents(limit = 100): Promise<EventRow[]> {
  return request(`/api/events?limit=${limit}`)
}
