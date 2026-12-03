<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  ApiError,
  cancelLearn,
  activateFollow,
  createLookupTable,
  createMideaFollowMeCodec,
  createProfile,
  createRemote,
  createTapoSensor,
  deleteCode,
  deleteProfile,
  discoverTapo,
  discoverTapoHubs,
  savedTapoAccount,
  followStatus,
  learnCode,
  listCodes,
  listDevices,
  listProfiles,
  listReadings,
  listRemotes,
  listSensors,
  pollSensor,
  sendCode,
  sendRaw,
  setProfileEnabled,
  updateRemote,
  type Code,
  type Device,
  type FollowProfile,
  type FollowStatus,
  type Remote,
  type Sensor,
  type TapoChild,
  type TapoHub,
} from '../api'
import { readMidea, readMideaFollowMe, withMideaFan, withMideaTemp } from '../midea'
import { useLiveRefresh } from '../live'

const ROLES = ['power', 'heat', 'cool', 'off'] as const
const KEY_ROLES = [
  'power',
  'up',
  'down',
  'heat',
  'cool',
  'fan-1',
  'fan-2',
  'fan-3',
  'fan-auto',
  'off',
] as const
const FAN_LEVELS = ['1', '2', '3', 'auto'] as const
// Midea's table starts at 17, not 16: a lower target has no code to send.
const MIN_TEMP = 17
const MAX_TEMP = 30

const { t, te } = useI18n()
const loading = ref(true)
const errorKey = ref('')
const noticeKey = ref('')
const devices = ref<Device[]>([])
const remotes = ref<Remote[]>([])
const codes = ref<Code[]>([])
const sensors = ref<Sensor[]>([])
const profiles = ref<FollowProfile[]>([])
const statuses = ref<FollowStatus[]>([])
const children = ref<TapoChild[]>([])
const hubs = ref<TapoHub[]>([])
const hubsSearched = ref(false)
let pendingPassword = ''
const deviceId = ref('')
const remoteId = ref('')
const sensorId = ref('')
const target = ref(22)
const room = ref<number | null>(null)
const remoteName = ref('')
const adding = ref(false)
const busy = ref('')
const listening = ref(false)
const signalTemp = ref(22)
const confirmingCode = ref('')
const hubHost = ref('')
const hubUser = ref('')
const hubPassword = ref('')
const savedTapo = ref(false)
const fanLevel = ref<string>('auto')
const tapoAccount = ref<HTMLElement | null>(null)

const selectedRemote = computed(() => remotes.value.find((item) => item.id === remoteId.value))
const followIds = ref<Record<string, string>>({})
const deviceProfiles = computed(() => profiles.value.filter((item) => item.device_id === deviceId.value))
const activeProfile = computed(() => {
  const id = followIds.value[remoteId.value]
  return profiles.value.find((item) => item.id === id && item.enabled && item.device_id === deviceId.value)
})
const following = computed(() => Boolean(activeProfile.value))
const learnedTemps = computed(() => {
  const rows = new Map<number, string>()
  for (const code of codes.value) {
    const match = /^ifeel-(\d+)$/.exec(code.name)
    if (!match || !code.frame_hex) continue
    const temperature = Number(match[1])
    if (temperature >= MIN_TEMP && temperature <= MAX_TEMP) rows.set(temperature, code.frame_hex)
  }
  return [...rows.entries()].map(([temperature_c, frame_hex]) => ({ temperature_c, frame_hex }))
})
const listeningLine = computed(() => {
  if (busy.value === 'ifeel-on') return t('climate.listeningActivation')
  const ifeel = /^ifeel-(\d+)$/.exec(busy.value)
  if (ifeel) return t('climate.listeningIfeel', { temp: Number(ifeel[1]) })
  if (busy.value === 'up' || busy.value === 'down' || ROLES.includes(busy.value as (typeof ROLES)[number])) {
    return t('climate.listeningButton', { name: t(`climate.${busy.value}`) })
  }
  return t('climate.listening')
})
function clock(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
}

const followLine = computed(() => {
  if (!activeProfile.value) return t('climate.followOff')
  const status = statuses.value.find((item) => item.profile_id === activeProfile.value?.id)
  if (!status) return t('climate.followWaiting')
  const sensor = status.sensor_c == null ? '—' : formatTemp(status.sensor_c)
  const reported = status.reported_c == null ? '—' : formatTemp(status.reported_c)
  if (status.health === 'ok') {
    if (status.sent_at && status.activated_at && status.sent_at === status.activated_at) {
      return t('climate.followActivatedWithTemp', { sensor, reported, time: clock(status.activated_at) })
    }
    return t('climate.followOk', { sensor, reported, time: clock(status.sent_at) })
  }
  if (status.detail === 'activation') return t('climate.followActivated', { time: clock(status.activated_at) })
  if (status.detail === 'codec') return t('climate.followNoSignal', { sensor })
  if (status.detail === 'stale') return t('climate.state.stale')
  if (status.detail === 'range') return t('climate.state.range')
  if (status.health === 'waiting') return t('climate.followWaiting')
  const key = status.detail ? `climate.state.${status.detail}` : `climate.state.${status.state}`
  return te(key) ? t(key) : t('climate.state.error')
})
const followSetup = ref<HTMLElement | null>(null)
const showSetup = ref(false)
const setupAttention = ref(false)
let setupTimer = 0
const isMidea = computed(() =>
  codes.value.some((code) => Boolean(readMidea(code.frame_hex) || readMideaFollowMe(code.frame_hex))),
)
const mideaTailByte = computed(() => {
  for (const code of codes.value) {
    const parsed = readMideaFollowMe(code.frame_hex)
    if (parsed) return parsed.tailByte
  }
  return 0x6e
})
const followReady = computed(() =>
  isMidea.value
    ? Boolean(sensorId.value)
    : Boolean(sensorId.value && known('ifeel-on') && learnedTemps.value.length > 0),
)
const learnedDegrees = computed(() =>
  learnedTemps.value.map((row) => row.temperature_c).sort((left, right) => left - right),
)
const currentSensorName = computed(
  () => sensors.value.find((item) => item.id === sensorId.value)?.name ?? '',
)
const keyRows = computed(() => {
  const rows = KEY_ROLES.map((name) => ({
    name,
    label: codeLabel(name),
    code: codes.value.find((item) => item.name === name),
  }))
  const signals = [...codes.value]
    .filter((code) => code.name === 'ifeel-on' || /^ifeel-\d+$/.test(code.name))
    .sort((left, right) => {
      const leftDegree = Number(/^ifeel-(\d+)$/.exec(left.name)?.[1] ?? 0)
      const rightDegree = Number(/^ifeel-(\d+)$/.exec(right.name)?.[1] ?? 0)
      if (left.name === 'ifeel-on') return -1
      if (right.name === 'ifeel-on') return 1
      return leftDegree - rightDegree
    })
    .map((code) => ({ name: code.name, label: codeLabel(code.name), code }))
  return [...rows, ...signals]
})
const roomLine = computed(() => {
  const name = sensors.value.find((item) => item.id === sensorId.value)?.name
  if (!name) return t('climate.noSensorForRemote')
  if (room.value === null) return name
  return `${name} ${formatTemp(room.value)}`
})

function formatTemp(value: number): string {
  return `${value.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°`
}

function showError(error: unknown) {
  noticeKey.value = ''
  if (error instanceof ApiError && te(error.translationKey)) errorKey.value = error.translationKey
  else errorKey.value = 'errors.generic'
}

function known(name: string): boolean {
  return codes.value.some((code) => code.name === name)
}

function codeLabel(name: string): string {
  if (name === 'ifeel-on') return t('climate.activationCode')
  const ifeel = /^ifeel-(\d+)$/.exec(name)
  if (ifeel) return t('climate.ifeelCode', { temp: Number(ifeel[1]) })
  if (name === 'fan-auto') return t('climate.fanAuto')
  const fan = /^fan-(\d+)$/.exec(name)
  if (fan) return t('climate.fanLevel', { level: fan[1] })
  if (name === 'up' || name === 'down' || ROLES.includes(name as (typeof ROLES)[number])) return t(`climate.${name}`)
  return name
}

function fanCodeName(level: string): string {
  return level === 'auto' ? 'fan-auto' : `fan-${level}`
}

function readTarget(id: string) {
  const remote = remotes.value.find((item) => item.id === id)
  const saved = remote?.target_c
  target.value = typeof saved === 'number' && saved >= MIN_TEMP && saved <= MAX_TEMP ? saved : 22
  const fan = remote?.fan_level ?? 'auto'
  fanLevel.value = (FAN_LEVELS as readonly string[]).includes(fan) ? fan : 'auto'
}

async function chooseFan(level: string) {
  if (!remoteId.value || busy.value) return
  const name = fanCodeName(level)
  const existing = [...codes.value].reverse().find((code) => code.name === name)
  const previous = fanLevel.value
  errorKey.value = ''
  noticeKey.value = ''
  fanLevel.value = level
  busy.value = name
  try {
    await updateRemote(remoteId.value, { fanLevel: level })
    remotes.value = remotes.value.map((remote) =>
      remote.id === remoteId.value ? { ...remote, fan_level: level } : remote,
    )
  } catch (error) {
    fanLevel.value = previous
    busy.value = ''
    showError(error)
    return
  }
  busy.value = ''
  if (!existing) {
    await press(name)
    return
  }
  busy.value = name
  try {
    await sendCode(existing.id)
    noticeKey.value = 'climate.sent'
  } catch (error) {
    showError(error)
  } finally {
    busy.value = ''
  }
}

function savedSensor(id: string): string {
  if (!id) return ''
  const remote = remotes.value.find((item) => item.id === id)
  return remote?.sensor_id ?? ''
}

async function rememberSensor(id: string) {
  if (!remoteId.value) {
    errorKey.value = 'climate.needRemote'
    return
  }
  sensorId.value = id
  try {
    const updated = await updateRemote(remoteId.value, { sensorId: id })
    remotes.value = remotes.value.map((remote) => (remote.id === updated.id ? updated : remote))
  } catch (error) {
    showError(error)
  }
}

function rememberFollow(remote: string, profile: string) {
  followIds.value = { ...followIds.value, [remote]: profile }
}

function applyRemoteSensor() {
  const saved = savedSensor(remoteId.value)
  sensorId.value = sensors.value.some((item) => item.id === saved) ? saved : ''
}

function loadFollowIds() {
  const next: Record<string, string> = {}
  for (const remote of remotes.value) {
    const enabled = profiles.value.filter((profile) => profile.device_id === remote.device_id && profile.enabled)
    const saved = enabled.length === 1 ? enabled[0]!.id : ''
    if (saved) next[remote.id] = saved
  }
  followIds.value = next
}

function sensorForChild(child: TapoChild): Sensor | undefined {
  const host = hubHost.value.trim()
  return sensors.value.find((item) => item.config?.child_id === child.child_id && item.config?.host === host)
}

function assignment(child: TapoChild): string {
  const sensor = sensorForChild(child)
  if (!sensor) return ''
  return remotes.value.find((item) => savedSensor(item.id) === sensor.id)?.name ?? ''
}

function remoteSensorName(id: string): string {
  const sensor = sensors.value.find((item) => item.id === savedSensor(id))
  return sensor?.name ?? ''
}

function linkedToCurrent(child: TapoChild): boolean {
  const sensor = sensorForChild(child)
  return Boolean(sensor && sensor.id === sensorId.value)
}

async function loadRemotes() {
  const listed = deviceId.value ? await listRemotes(deviceId.value) : []
  remotes.value = listed.filter((item) => item.icon === 'climate')
  if (!remotes.value.some((item) => item.id === remoteId.value)) {
    remoteId.value = remotes.value[0]?.id ?? ''
  }
}

async function loadCodes() {
  const wanted = remoteId.value
  const listed = wanted ? await listCodes(wanted) : []
  if (remoteId.value !== wanted) return
  codes.value = listed
  if (wanted) readTarget(wanted)
}

async function loadSensors() {
  sensors.value = await listSensors()
  applyRemoteSensor()
}

async function loadFollow() {
  profiles.value = await listProfiles()
  statuses.value = await followStatus()
  loadFollowIds()
  if (remoteId.value && !followIds.value[remoteId.value]) {
    const enabled = deviceProfiles.value.filter((item) => item.enabled)
    if (enabled.length === 1) rememberFollow(remoteId.value, enabled[0].id)
  }
}

async function refreshRoom() {
  const wanted = sensorId.value
  const sensor = sensors.value.find((item) => item.id === wanted)
  if (!sensor) {
    if (sensorId.value === wanted) room.value = null
    return
  }
  const readings = await listReadings(sensor.id)
  if (sensorId.value !== wanted) return
  const latest = readings[0]
  const age = latest ? Date.now() - new Date(latest.recorded_at).getTime() : Number.POSITIVE_INFINITY
  const polled = sensor.adapter_type === 'tapo' || sensor.adapter_type === 'http_json'
  if (polled && age > 180000) {
    const reading = await pollSensor(sensor.id)
    if (sensorId.value !== wanted) return
    room.value = reading.temperature_c
    return
  }
  room.value = latest?.temperature_c ?? null
}

async function refreshLive() {
  try {
    await loadRemotes()
    await loadCodes()
    await loadFollow()
    await refreshRoom()
    if (errorKey.value === 'errors.sensor.poll') errorKey.value = ''
  } catch (error) {
    if (room.value === null) showError(error)
  }
}

async function loadDevice() {
  errorKey.value = ''
  await loadRemotes()
  await loadCodes()
  await loadSensors()
  await refreshLive()
}

onMounted(async () => {
  try {
    devices.value = await listDevices()
    deviceId.value = devices.value[0]?.id ?? ''
    if (deviceId.value) await loadDevice()
    await loadTapoAccount()
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
})

useLiveRefresh(
  async () => {
    if (deviceId.value) await refreshLive()
  },
  {
    intervalMs: 20000,
    when: () => !busy.value && !listening.value,
  },
)

onUnmounted(() => {
  window.clearTimeout(setupTimer)
})

watch(deviceId, async (id, previous) => {
  if (!id || id === previous || loading.value) return
  try {
    await loadDevice()
  } catch (error) {
    showError(error)
  }
})

watch(remoteId, async (id, previous) => {
  if (!id || id === previous) return
  applyRemoteSensor()
  try {
    await loadCodes()
    if (!sensorId.value) room.value = null
    else await refreshRoom()
  } catch (error) {
    showError(error)
  }
})

watch(sensorId, async (id, previous) => {
  if (id === previous) return
  if (!id) {
    room.value = null
    return
  }
  try {
    await refreshRoom()
  } catch (error) {
    showError(error)
  }
})

async function addRemote() {
  errorKey.value = ''
  try {
    const created = await createRemote(deviceId.value, remoteName.value.trim(), 'climate')
    remoteName.value = ''
    adding.value = false
    await loadRemotes()
    remoteId.value = created.id
  } catch (error) {
    showError(error)
  }
}

async function press(name: string): Promise<'sent' | 'learned' | false> {
  if (!remoteId.value || busy.value) return false
  errorKey.value = ''
  noticeKey.value = ''
  const existing = [...codes.value].reverse().find((code) => code.name === name)
  busy.value = name
  try {
    if (existing) {
      await sendCode(existing.id)
      if (name === 'power') await refreshLive()
      else noticeKey.value = 'climate.sent'
      return 'sent'
    }
    listening.value = true
    noticeKey.value = 'climate.listening'
    await learnCode(remoteId.value, name)
    await loadCodes()
    noticeKey.value = 'climate.learned'
    return 'learned'
  } catch (error) {
    showError(error)
    return false
  } finally {
    listening.value = false
    busy.value = ''
  }
}

async function cancelListening() {
  if (!remoteId.value) return
  try {
    await cancelLearn(remoteId.value)
  } catch (error) {
    showError(error)
  }
}

function temperatureFrame(): string {
  const found = [...codes.value].reverse().find((code) => readMidea(code.frame_hex)?.on)
  return found?.frame_hex ?? ''
}

async function bump(delta: number) {
  const frame = temperatureFrame()
  if (frame && deviceId.value) {
    if (!remoteId.value || busy.value) return
    const next = Math.min(30, Math.max(17, target.value + delta))
    // The frame carries the fan too: keep the speed the user chose, or + would reset it.
    const withFan = withMideaFan(frame, fanLevel.value)
    errorKey.value = ''
    noticeKey.value = ''
    busy.value = delta > 0 ? 'up' : 'down'
    try {
      await sendRaw(deviceId.value, withMideaTemp(withFan, next))
      target.value = next
      await updateRemote(remoteId.value, { targetC: next })
      noticeKey.value = 'climate.sent'
    } catch (error) {
      showError(error)
    } finally {
      busy.value = ''
    }
    return
  }
  const result = await press(delta > 0 ? 'up' : 'down')
  if (result !== 'sent') return
  const next = Math.min(MAX_TEMP, Math.max(MIN_TEMP, target.value + delta))
  target.value = next
  await updateRemote(remoteId.value, { targetC: next })
}

async function relearn(code: Code) {
  if (!remoteId.value || busy.value) return
  errorKey.value = ''
  busy.value = code.name
  listening.value = true
  noticeKey.value = 'climate.listening'
  try {
    const created = await learnCode(remoteId.value, code.name)
    if (created.id !== code.id) await deleteCode(code.id)
    await loadCodes()
    noticeKey.value = 'climate.learned'
  } catch (error) {
    showError(error)
  } finally {
    listening.value = false
    busy.value = ''
  }
}

async function removeCode(code: Code) {
  if (confirmingCode.value !== code.id) {
    confirmingCode.value = code.id
    return
  }
  errorKey.value = ''
  try {
    await deleteCode(code.id)
    confirmingCode.value = ''
    await loadCodes()
  } catch (error) {
    showError(error)
  }
}

async function learnNamed(name: string, done: string) {
  if (!remoteId.value || busy.value) return
  errorKey.value = ''
  noticeKey.value = ''
  busy.value = name
  listening.value = true
  try {
    const created = await learnCode(remoteId.value, name)
    const previous = codes.value.find((code) => code.name === name && code.id !== created.id)
    if (previous) await deleteCode(previous.id)
    await loadCodes()
    noticeKey.value = done
  } catch (error) {
    showError(error)
  } finally {
    listening.value = false
    busy.value = ''
  }
}

function learnIfeel() {
  return learnNamed(`ifeel-${signalTemp.value}`, 'climate.ifeelLearned')
}

function learnKey(name: string) {
  return learnNamed(name, 'climate.learned')
}

function learnActivation() {
  return learnNamed('ifeel-on', 'climate.activationLearned')
}

function stepSignal(delta: number) {
  signalTemp.value = Math.min(MAX_TEMP, Math.max(MIN_TEMP, signalTemp.value + delta))
}

function revealSetup() {
  showSetup.value = true
  setupAttention.value = true
  window.clearTimeout(setupTimer)
  void nextTick(() => followSetup.value?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }))
  setupTimer = window.setTimeout(() => {
    setupAttention.value = false
  }, 1800)
}

async function toggleFollow() {
  if (!deviceId.value || !remoteId.value || busy.value) return
  errorKey.value = ''
  noticeKey.value = ''
  if (!activeProfile.value && !followReady.value) {
    revealSetup()
    return
  }
  if (activeProfile.value) {
    try {
      await setProfileEnabled(activeProfile.value.id, false)
      await loadFollow()
    } catch (error) {
      showError(error)
    }
    return
  }
  if (!sensorId.value) {
    errorKey.value = 'climate.needSensor'
    return
  }
  const activation = codes.value.find((code) => code.name === 'ifeel-on')
  if (!isMidea.value) {
    if (learnedTemps.value.length === 0) {
      errorKey.value = 'climate.needTemps'
      return
    }
    if (!activation) {
      errorKey.value = 'climate.needActivation'
      return
    }
  }
  busy.value = 'follow'
  try {
    const remote = selectedRemote.value
    for (const profile of deviceProfiles.value) {
      if (profile.enabled) await setProfileEnabled(profile.id, false)
    }
    const codec = isMidea.value
      ? await createMideaFollowMeCodec(`Midea ${remote?.name ?? remoteId.value}`, mideaTailByte.value)
      : await createLookupTable(`Clima ${remote?.name ?? remoteId.value}`, learnedTemps.value)
    const created = await createProfile({
      name: `Segui ${remote?.name ?? ''}`.trim(),
      deviceId: deviceId.value,
      sensorId: sensorId.value,
      codecId: codec.id,
      mode: 'live',
      enabled: false,
      intervalSeconds: 180,
      activationCodeId: isMidea.value ? undefined : activation?.id,
    })
    const previous = followIds.value[remoteId.value]
    if (previous && previous !== created.id) await deleteProfile(previous)
    await setProfileEnabled(created.id, true)
    rememberFollow(remoteId.value, created.id)
    await activateFollow(created.id)
    await refreshLive()
    showSetup.value = false
  } catch (error) {
    showError(error)
  } finally {
    busy.value = ''
  }
}

const chosenHub = computed(() => hubs.value.find((hub) => hub.ip === hubHost.value.trim()))
const tapoError = computed(() =>
  errorKey.value.startsWith('errors.tapo') || errorKey.value === 'errors.ip' ? errorKey.value : '',
)

function revealAccount() {
  void nextTick(() => tapoAccount.value?.scrollIntoView?.({ block: 'end' }))
}

function chooseHub(hub: TapoHub) {
  hubHost.value = hub.ip
  children.value = []
  revealAccount()
}

async function searchHubs() {
  errorKey.value = ''
  busy.value = 'hubs'
  try {
    hubs.value = await discoverTapoHubs()
    hubsSearched.value = true
    if (hubs.value.length === 1) chooseHub(hubs.value[0])
    else revealAccount()
  } catch (error) {
    showError(error)
  } finally {
    busy.value = ''
  }
}

async function loadTapoAccount() {
  try {
    const account = await savedTapoAccount()
    if (!account) return
    hubHost.value = account.host
    hubUser.value = account.username
    savedTapo.value = account.password_set
    children.value = await discoverTapo(account.host, account.username)
  } catch {
    savedTapo.value = false
  }
}

async function findTapo() {
  errorKey.value = ''
  const host = hubHost.value.trim()
  if (!host) {
    errorKey.value = 'errors.ip'
    return
  }
  busy.value = 'tapo'
  try {
    pendingPassword = hubPassword.value
    children.value = await discoverTapo(host, hubUser.value.trim(), pendingPassword)
    savedTapo.value = true
    hubPassword.value = ''
  } catch (error) {
    showError(error)
  } finally {
    busy.value = ''
  }
}

async function useChild(child: TapoChild) {
  errorKey.value = ''
  if (!remoteId.value) {
    errorKey.value = 'climate.needRemote'
    return
  }
  const host = hubHost.value.trim()
  const existing = sensors.value.find(
    (item) => item.config?.child_id === child.child_id && item.config?.host === host,
  )
  if (existing && existing.id === sensorId.value) return
  busy.value = child.child_id
  try {
    const sensor = existing ?? await createTapoSensor(
      child.name || child.model,
      hubHost.value.trim(),
      hubUser.value.trim(),
      pendingPassword,
      child.child_id,
    )
    hubPassword.value = ''
    await loadSensors()
    rememberSensor(sensor.id)
    await refreshRoom()
  } catch (error) {
    showError(error)
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <main class="screen">
    <header class="page-head">
      <p class="eyebrow">
        {{ t('app.eyebrow') }}
      </p>
      <h1>{{ t('remotes.title') }}</h1>
      <p class="lead">
        {{ t('climate.lead') }}
      </p>
    </header>
    <p
      v-if="loading"
      class="banner"
      role="status"
    >
      {{ t('common.loading') }}
    </p>
    <p
      v-if="errorKey"
      class="banner banner-alert"
      role="alert"
    >
      {{ t(errorKey) }}
    </p>
    <p
      v-else-if="listening"
      class="banner"
      role="status"
    >
      {{ listeningLine }}
    </p>
    <p
      v-else-if="noticeKey"
      class="banner"
      role="status"
    >
      {{ t(noticeKey) }}
    </p>
    <section
      v-if="!loading && devices.length === 0"
      class="empty"
    >
      <strong>{{ t('climate.emptyDevices') }}</strong>
      <span>{{ t('climate.emptyDevicesHint') }}</span>
    </section>
    <template v-else-if="!loading">
      <p class="section-title">
        {{ t('remotes.device') }}
      </p>
      <div
        class="chips"
        role="group"
        :aria-label="t('remotes.device')"
      >
        <button
          v-for="device in devices"
          :key="device.id"
          class="chip chip-button"
          :class="{ 'is-on': device.id === deviceId }"
          type="button"
          @click="deviceId = device.id"
        >
          {{ device.name }}
        </button>
      </div>
      <p class="section-title">
        {{ t('remotes.remote') }}
      </p>
      <div
        class="chips"
        role="group"
        :aria-label="t('remotes.remote')"
      >
        <button
          v-for="remote in remotes"
          :key="remote.id"
          class="chip chip-button"
          :class="{ 'is-on': remote.id === remoteId }"
          type="button"
          @click="remoteId = remote.id"
        >
          <span>{{ remote.name }}</span>
          <span
            v-if="remoteSensorName(remote.id)"
            class="meta"
          >{{ remoteSensorName(remote.id) }}</span>
        </button>
        <button
          class="chip chip-button"
          type="button"
          @click="adding = !adding"
        >
          {{ t('climate.add') }}
        </button>
      </div>
      <form
        v-if="adding"
        class="panel"
        @submit.prevent="addRemote"
      >
        <label class="field">
          <span>{{ t('common.name') }}</span>
          <input
            v-model="remoteName"
            required
          >
        </label>
        <button
          class="btn btn-primary"
          type="submit"
          :disabled="!deviceId"
        >
          {{ t('common.add') }}
        </button>
      </form>
      <p
        v-if="remotes.length === 0"
        class="empty"
      >
        <strong>{{ t('climate.emptyRemote') }}</strong>
      </p>
      <section
        v-else-if="selectedRemote"
        class="remote"
        :aria-label="selectedRemote.name"
      >
        <div class="lcd">
          <p class="lcd-target">
            {{ target }}°
          </p>
          <p class="lcd-room">
            {{ roomLine }}
          </p>
          <p
            v-if="listening"
            class="lcd-follow"
          >
            {{ listeningLine }}
          </p>
          <button
            v-if="listening"
            class="btn"
            type="button"
            @click="cancelListening"
          >
            {{ t('climate.cancel') }}
          </button>
          <p
            v-else-if="noticeKey"
            class="lcd-follow"
          >
            {{ t(noticeKey) }}
          </p>
          <p
            v-else
            class="lcd-follow"
          >
            {{ followLine }}
          </p>
        </div>
        <div class="pad">
          <div class="pad-temp">
            <button
              class="pad-round"
              :class="{ 'is-missing': !temperatureFrame() && !known('up') }"
              type="button"
              :aria-label="t('climate.up')"
              :disabled="Boolean(busy)"
              @click="bump(1)"
            >
              +
            </button>
            <button
              class="pad-round"
              :class="{ 'is-missing': !temperatureFrame() && !known('down') }"
              type="button"
              :aria-label="t('climate.down')"
              :disabled="Boolean(busy)"
              @click="bump(-1)"
            >
              −
            </button>
          </div>
          <button
            class="pad-round pad-power"
            :class="{ 'is-missing': !known('power') }"
            type="button"
            :disabled="Boolean(busy)"
            @click="press('power')"
          >
            {{ t('climate.power') }}
          </button>
        </div>
        <div class="remote-keys">
          <button
            v-for="role in ROLES.filter((item) => item !== 'power')"
            :key="role"
            class="remote-key"
            :class="{ 'is-missing': !known(role) }"
            type="button"
            :disabled="Boolean(busy)"
            @click="press(role)"
          >
            {{ t(`climate.${role}`) }}
          </button>
        </div>
        <div class="fan-row">
          <strong class="fan-label">{{ t('climate.fan') }}</strong>
          <div
            class="fan-bar"
            role="radiogroup"
            :aria-label="t('climate.fan')"
          >
            <button
              v-for="level in FAN_LEVELS.filter((item) => item !== 'auto')"
              :key="level"
              class="fan-step"
              type="button"
              role="radio"
              :aria-checked="fanLevel === level"
              :aria-label="t('climate.fanLevel', { level })"
              :class="{ 'is-on': fanLevel === level, 'is-missing': !known(fanCodeName(level)) }"
              :disabled="Boolean(busy)"
              @click="chooseFan(level)"
            >
              <span
                class="fan-bars"
                aria-hidden="true"
              >
                <span
                  v-for="bar in 3"
                  :key="bar"
                  class="fan-bar-line"
                  :class="{ 'is-filled': bar <= Number(level) }"
                />
              </span>
              <span class="fan-step-text">{{ level }}</span>
            </button>
            <button
              class="fan-step fan-auto"
              type="button"
              role="radio"
              :aria-checked="fanLevel === 'auto'"
              :aria-label="t('climate.fanAuto')"
              :class="{ 'is-on': fanLevel === 'auto', 'is-missing': !known('fan-auto') }"
              :disabled="Boolean(busy)"
              @click="chooseFan('auto')"
            >
              {{ t('climate.fanAuto') }}
            </button>
          </div>
        </div>
        <div class="follow-row">
          <div>
            <strong>{{ t('climate.follow') }}</strong>
            <span>{{ followReady ? (isMidea ? t('climate.followAuto') : t('climate.learnedCount', { count: learnedTemps.length })) : t('climate.followSetup') }}</span>
          </div>
          <button
            class="switch"
            type="button"
            role="switch"
            :aria-checked="following"
            :aria-label="t('climate.follow')"
            :disabled="Boolean(busy)"
            @click="toggleFollow"
          />
        </div>
        <p class="remote-hint">
          {{ t('climate.remoteHint') }}
        </p>
      </section>
      <section
        v-if="selectedRemote && showSetup"
        ref="followSetup"
        class="panel"
        :class="{ 'is-attention': setupAttention }"
      >
        <div class="sheet-head">
          <h2>{{ t('climate.setupTitle') }}</h2>
          <button
            class="btn"
            type="button"
            @click="showSetup = false"
          >
            {{ t('climate.closeSetup') }}
          </button>
        </div>
        <p class="help">
          {{ isMidea ? t('climate.setupLeadMidea') : t('climate.setupLead') }}
        </p>
        <p class="help">
          {{ t('climate.setupLeadExtra') }}
        </p>
        <ol class="steps">
          <li
            class="step"
            :class="{ 'is-done': Boolean(sensorId) }"
          >
            <span class="step-mark">{{ sensorId ? '✓' : '1' }}</span>
            <div>
              <strong>{{ t('climate.stepSensor') }}</strong>
              <p v-if="currentSensorName">
                {{ t('climate.stepSensorDone', { name: currentSensorName }) }}
              </p>
              <p v-else>
                {{ t('climate.stepSensorHelp') }}
              </p>
              <div
                v-if="sensors.length > 0"
                class="chips"
              >
                <button
                  v-for="sensor in sensors"
                  :key="sensor.id"
                  class="chip chip-button"
                  :class="{ 'is-on': sensor.id === sensorId }"
                  type="button"
                  @click="rememberSensor(sensor.id)"
                >
                  {{ sensor.name }}
                </button>
              </div>
              <p
                v-else
                class="help"
              >
                {{ t('climate.stepSensorMissing') }}
              </p>
            </div>
          </li>
          <li
            v-if="!isMidea"
            class="step"
            :class="{ 'is-done': known('ifeel-on') }"
          >
            <span class="step-mark">{{ known('ifeel-on') ? '✓' : '2' }}</span>
            <div>
              <strong>{{ t('climate.stepBeep') }}</strong>
              <p>{{ known('ifeel-on') ? t('climate.stepBeepDone') : t('climate.stepBeepHelp') }}</p>
              <button
                class="btn"
                :class="{ 'btn-primary': Boolean(sensorId) && !known('ifeel-on') }"
                type="button"
                :disabled="Boolean(busy)"
                @click="learnActivation"
              >
                {{ busy === 'ifeel-on' ? t('climate.listeningShort') : known('ifeel-on') ? t('climate.relearnActivation') : t('climate.learnActivation') }}
              </button>
              <p
                v-if="busy === 'ifeel-on'"
                class="step-status"
              >
                {{ t('climate.listeningActivation') }}
              </p>
            </div>
          </li>
          <li
            v-if="!isMidea"
            class="step"
            :class="{ 'is-done': learnedDegrees.length > 0 }"
          >
            <span class="step-mark">{{ learnedDegrees.length > 0 ? '✓' : '3' }}</span>
            <div>
              <strong>{{ t('climate.stepQuiet') }}</strong>
              <p>{{ t('climate.stepQuietHelp') }}</p>
              <p>{{ t('climate.stepQuietHow') }}</p>
              <p>{{ learnedDegrees.length ? t('climate.stepQuietDone', { list: learnedDegrees.map((degree) => `${degree}°`).join(', ') }) : t('climate.stepQuietNone') }}</p>
              <div class="follow-capture">
                <button
                  class="btn"
                  type="button"
                  :disabled="Boolean(busy) || signalTemp <= MIN_TEMP"
                  :aria-label="t('climate.down')"
                  @click="stepSignal(-1)"
                >
                  −
                </button>
                <span>{{ signalTemp }}°</span>
                <button
                  class="btn"
                  type="button"
                  :disabled="Boolean(busy) || signalTemp >= MAX_TEMP"
                  :aria-label="t('climate.up')"
                  @click="stepSignal(1)"
                >
                  +
                </button>
                <button
                  class="btn"
                  :class="{ 'btn-primary': known('ifeel-on') && learnedDegrees.length === 0 }"
                  type="button"
                  :disabled="Boolean(busy)"
                  @click="learnIfeel"
                >
                  {{ busy === `ifeel-${signalTemp}` ? t('climate.listeningShort') : known(`ifeel-${signalTemp}`) ? t('climate.relearn') : t('climate.learnIfeel', { temp: signalTemp }) }}
                </button>
              </div>
              <p
                v-if="busy === `ifeel-${signalTemp}`"
                class="step-status"
              >
                {{ t('climate.listeningIfeel', { temp: signalTemp }) }}
              </p>
            </div>
          </li>
        </ol>
        <div class="follow-ready">
          <div>
            <strong>{{ t('climate.follow') }}</strong>
            <p v-if="!following">
              {{ t('climate.setupReady') }}
            </p>
            <p>{{ followLine }}</p>
          </div>
          <button
            class="switch"
            type="button"
            role="switch"
            :aria-checked="following"
            :aria-label="t('climate.follow')"
            :disabled="Boolean(busy)"
            @click="toggleFollow"
          />
        </div>
      </section>
      <section
        v-if="selectedRemote"
        class="panel"
      >
        <h2>{{ t('climate.keysTitle') }}</h2>
        <p class="help">
          {{ t('climate.keysHint') }}
        </p>
        <ul class="stack">
          <li
            v-for="row in keyRows"
            :key="row.name"
            class="card key-row"
          >
            <div class="card-main">
              <strong>{{ row.label }}</strong>
              <span class="meta">{{ row.code ? t('climate.keyLearned') : t('climate.keyMissing') }}</span>
            </div>
            <div class="actions">
              <button
                v-if="row.code"
                class="btn"
                type="button"
                :disabled="Boolean(busy)"
                @click="relearn(row.code)"
              >
                {{ t('climate.relearn') }}
              </button>
              <button
                v-else
                class="btn btn-primary"
                type="button"
                :disabled="Boolean(busy)"
                @click="learnKey(row.name)"
              >
                {{ t('climate.learnKey') }}
              </button>
              <button
                v-if="row.code"
                class="btn btn-danger"
                type="button"
                :disabled="Boolean(busy)"
                @click="removeCode(row.code)"
              >
                {{ confirmingCode === row.code.id ? t('common.confirmDelete') : t('common.delete') }}
              </button>
            </div>
          </li>
        </ul>
      </section>
    </template>
    <section
      v-if="!loading"
      class="panel"
    >
      <h2>{{ t('climate.tapoTitle') }}</h2>
      <p class="help">
        {{ t('climate.tapoHelp') }}
      </p>
      <p
        v-if="savedTapo"
        class="banner"
      >
        {{ t('climate.tapoSaved', { user: hubUser, host: hubHost }) }}
      </p>
      <button
        class="btn btn-primary"
        type="button"
        :disabled="Boolean(busy)"
        @click="searchHubs"
      >
        {{ busy === 'hubs' ? t('climate.searchingHubs') : t('climate.searchHubs') }}
      </button>
      <p
        v-if="hubsSearched && !busy && hubs.length === 0"
        class="empty"
      >
        <strong>{{ t('climate.noHubs') }}</strong>
      </p>
      <ul class="stack">
        <li
          v-for="hub in hubs"
          :key="hub.mac || hub.ip"
        >
          <button
            class="card hub-pick"
            type="button"
            :class="{ 'is-on': hub.ip === hubHost }"
            :aria-pressed="hub.ip === hubHost"
            :disabled="Boolean(busy)"
            @click="chooseHub(hub)"
          >
            <span class="card-main">
              <strong>{{ hub.name }}</strong>
              <span class="meta">{{ hub.model }} · {{ hub.ip }}</span>
            </span>
            <span class="hub-state">{{ hub.ip === hubHost ? t('climate.chosenHub') : t('climate.chooseHub') }}</span>
          </button>
        </li>
      </ul>
      <form
        ref="tapoAccount"
        class="tapo-form"
        @submit.prevent="findTapo"
      >
        <p
          v-if="chosenHub"
          class="banner"
        >
          {{ chosenHub.name }} · {{ chosenHub.ip }}
        </p>
        <label class="field">
          <span>{{ t('climate.account') }}</span>
          <input
            v-model="hubUser"
            type="email"
            autocomplete="off"
            required
          >
        </label>
        <label class="field">
          <span>{{ t('climate.password') }}</span>
          <input
            v-model="hubPassword"
            type="password"
            autocomplete="off"
            :required="!savedTapo"
            :placeholder="savedTapo ? '••••••••' : ''"
          >
        </label>
        <p
          v-if="tapoError"
          class="banner banner-alert"
          role="alert"
        >
          {{ t(tapoError) }}
        </p>
        <button
          class="btn btn-primary"
          type="submit"
          :disabled="Boolean(busy)"
        >
          {{ t('climate.find') }}
        </button>
        <details class="manual">
          <summary>{{ t('climate.manualHub') }}</summary>
          <label class="field">
            <span>{{ t('climate.hub') }}</span>
            <input
              v-model="hubHost"
              inputmode="decimal"
              autocomplete="off"
            >
          </label>
        </details>
      </form>
      <ul class="stack">
        <li
          v-for="child in children"
          :key="child.child_id"
          class="card"
        >
          <div class="card-head">
            <div class="card-main">
              <strong>{{ child.name }}</strong>
              <span class="meta">{{ child.model }} · {{ child.temperature_c === null ? '—' : formatTemp(child.temperature_c) }}</span>
              <span
                v-if="assignment(child)"
                class="meta"
              >{{ t('climate.linked', { remote: assignment(child) }) }}</span>
            </div>
            <button
              class="btn"
              type="button"
              :disabled="Boolean(busy) || !remoteId || linkedToCurrent(child)"
              @click="useChild(child)"
            >
              {{ linkedToCurrent(child) ? t('climate.linkedShort') : t('climate.useFor', { remote: selectedRemote?.name ?? '' }) }}
            </button>
          </div>
        </li>
      </ul>
    </section>
  </main>
</template>
