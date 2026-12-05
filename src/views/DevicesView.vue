<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  ApiError,
  createDevice,
  deleteDevice,
  discoverDevices,
  listDevices,
  provisionWifi,
  listSensors,
  testDevice,
  updateDevice,
  updateSensor,
  type Device,
  type DiscoveredDevice,
  type Sensor,
} from '../api'
import { useLiveRefresh } from '../live'

const { t, te } = useI18n()
const loading = ref(true)
const discovering = ref(false)
const searched = ref(false)
const errorKey = ref('')
const notice = ref('')
const devices = ref<Device[]>([])
const sensors = ref<Sensor[]>([])
const found = ref<DiscoveredDevice[]>([])
const foundNames = ref<Record<string, string>>({})
const name = ref('')
const ip = ref('')
const ssid = ref('')
const wifiPassword = ref('')
const security = ref(3)
const provisioning = ref(false)
const confirmingId = ref('')
const renamingId = ref('')
const renamingSensorId = ref('')
const renameName = ref('')

function showError(error: unknown) {
  notice.value = ''
  if (error instanceof ApiError && te(error.translationKey)) errorKey.value = error.translationKey
  else errorKey.value = 'errors.generic'
}

async function reload() {
  const [nextDevices, nextSensors] = await Promise.all([listDevices(), listSensors()])
  devices.value = nextDevices
  sensors.value = nextSensors
}

onMounted(async () => {
  try {
    await reload()
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
})

useLiveRefresh(() => reload(), {
  when: () =>
    !discovering.value && !provisioning.value && renamingId.value === '' && renamingSensorId.value === '',
})

async function joinWifi() {
  errorKey.value = ''
  notice.value = ''
  provisioning.value = true
  const password = wifiPassword.value
  wifiPassword.value = ''
  try {
    await provisionWifi(ssid.value.trim(), password, security.value)
    ssid.value = ''
    notice.value = t('devices.wifiSent')
  } catch (error) {
    showError(error)
  } finally {
    provisioning.value = false
  }
}

async function addDevice() {
  errorKey.value = ''
  try {
    await createDevice(ip.value.trim(), name.value.trim())
    name.value = ''
    ip.value = ''
    await reload()
  } catch (error) {
    showError(error)
  }
}

async function discover() {
  errorKey.value = ''
  notice.value = ''
  discovering.value = true
  try {
    found.value = await discoverDevices()
    searched.value = true
    for (const item of found.value) {
      if (!foundNames.value[item.mac]) foundNames.value[item.mac] = item.name || 'BroadLink'
    }
  } catch (error) {
    showError(error)
  } finally {
    discovering.value = false
  }
}

function alreadySaved(item: DiscoveredDevice): boolean {
  return devices.value.some((device) => device.mac === item.mac || device.ip === item.ip)
}

function modelLabel(model: string): string {
  if (model === 'rm4_mini') return 'RM4 mini'
  if (model === 'rm3_mini') return 'RM3 mini'
  return 'BroadLink'
}

async function addFound(item: DiscoveredDevice) {
  errorKey.value = ''
  const label = (foundNames.value[item.mac] || item.name || 'BroadLink').trim()
  if (!label) return
  try {
    await createDevice(item.ip, label)
    await reload()
  } catch (error) {
    showError(error)
  }
}

function startRename(device: Device) {
  confirmingId.value = ''
  renamingSensorId.value = ''
  errorKey.value = ''
  renameName.value = device.name
  renamingId.value = device.id
}

async function saveRename(device: Device) {
  const next = renameName.value.trim()
  if (!next) {
    errorKey.value = 'errors.device.name'
    return
  }
  if (next === device.name) {
    renamingId.value = ''
    return
  }
  errorKey.value = ''
  try {
    const updated = await updateDevice(device.id, next)
    devices.value = devices.value.map((item) =>
      item.id === updated.id ? { ...item, name: updated.name } : item,
    )
    renamingId.value = ''
  } catch (error) {
    showError(error)
  }
}

function formatTemp(value: number): string {
  return `${value.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°`
}

function sensorTemperature(sensor: Sensor): string {
  const value = sensor.temperature_c
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  return formatTemp(value)
}

function sensorLabel(sensor: Sensor): string {
  const kinds: Record<string, string> = {
    tapo: 'devices.sensorTapo',
    manual: 'devices.sensorManual',
    http_json: 'devices.sensorHttp',
    push: 'devices.sensorPush',
    ble: 'devices.sensorBle',
  }
  const key = kinds[sensor.adapter_type]
  const kind = t(key ?? 'devices.sensorOther')
  const host = sensor.config?.host
  return typeof host === 'string' && host.trim() ? `${kind} · ${host.trim()}` : kind
}

function startRenameSensor(sensor: Sensor) {
  confirmingId.value = ''
  renamingId.value = ''
  errorKey.value = ''
  renameName.value = sensor.name
  renamingSensorId.value = sensor.id
}

async function saveRenameSensor(sensor: Sensor) {
  const next = renameName.value.trim()
  if (!next) {
    errorKey.value = 'errors.sensor.name'
    return
  }
  if (next === sensor.name) {
    renamingSensorId.value = ''
    return
  }
  errorKey.value = ''
  try {
    const updated = await updateSensor(sensor.id, next)
    sensors.value = sensors.value.map((item) =>
      item.id === updated.id ? { ...item, name: updated.name } : item,
    )
    renamingSensorId.value = ''
  } catch (error) {
    showError(error)
  }
}

async function check(device: Device) {
  errorKey.value = ''
  try {
    const result = await testDevice(device.id)
    notice.value = result.online ? t('devices.online') : t('devices.offline')
  } catch (error) {
    showError(error)
  }
}

async function remove(device: Device) {
  if (confirmingId.value !== device.id) {
    confirmingId.value = device.id
    if (renamingId.value === device.id) renamingId.value = ''
    return
  }
  errorKey.value = ''
  try {
    await deleteDevice(device.id)
    confirmingId.value = ''
    await reload()
  } catch (error) {
    showError(error)
  }
}
</script>

<template>
  <main class="screen">
    <header class="page-head">
      <h1>{{ t('devices.title') }}</h1>
    </header>
    <section>
      <h2 class="section-title">
        {{ t('devices.list') }}
      </h2>
      <p
        v-if="loading"
        class="banner"
        role="status"
      >
        {{ t('common.loading') }}
      </p>
      <p
        v-else-if="errorKey"
        class="banner banner-alert"
        role="alert"
      >
        {{ t(errorKey) }}
      </p>
      <template v-else-if="devices.length === 0">
        <p
          class="empty"
          data-testid="devices-empty"
        >
          {{ t('common.empty') }}
        </p>
        <p class="hint">
          {{ t('devices.emptyHint') }}
        </p>
      </template>
      <p
        v-if="notice"
        class="banner"
        role="status"
      >
        {{ notice }}
      </p>
      <ul class="stack">
        <li
          v-for="device in devices"
          :key="device.id"
          class="card"
        >
          <div class="card-head">
            <div class="card-main">
              <strong>{{ device.name }}</strong>
              <span class="meta">{{ device.ip }}</span>
            </div>
            <button
              class="btn btn-danger"
              type="button"
              @click="remove(device)"
            >
              {{ confirmingId === device.id ? t('common.confirmDelete') : t('common.delete') }}
            </button>
          </div>
          <div class="actions">
            <button
              class="btn"
              type="button"
              @click="check(device)"
            >
              {{ t('devices.test') }}
            </button>
            <button
              v-if="renamingId !== device.id"
              class="text-action"
              type="button"
              data-action="rename-device"
              @click="startRename(device)"
            >
              {{ t('common.rename') }}
            </button>
          </div>
          <form
            v-if="renamingId === device.id"
            @submit.prevent="saveRename(device)"
          >
            <label class="field">
              <span>{{ t('common.name') }}</span>
              <input
                v-model="renameName"
                name="device-rename"
                required
                autofocus
              >
            </label>
            <button
              class="btn btn-primary"
              type="submit"
            >
              {{ t('common.save') }}
            </button>
            <button
              class="btn"
              type="button"
              @click="renamingId = ''"
            >
              {{ t('common.cancel') }}
            </button>
          </form>
        </li>
      </ul>
    </section>
    <section>
      <h2 class="section-title">
        {{ t('devices.sensors') }}
      </h2>
      <p
        v-if="!loading && sensors.length === 0 && !errorKey"
        class="empty"
        data-testid="sensors-empty"
      >
        {{ t('devices.sensorsEmpty') }}
      </p>
      <ul
        v-else-if="!loading"
        class="stack"
      >
        <li
          v-for="sensor in sensors"
          :key="sensor.id"
          class="card"
        >
          <div class="card-head">
            <div class="card-main">
              <strong>{{ sensor.name }}</strong>
              <span class="meta">{{ sensorLabel(sensor) }}</span>
            </div>
            <span
              v-if="sensorTemperature(sensor)"
              class="sensor-reading"
              data-testid="sensor-temp"
            >{{ sensorTemperature(sensor) }}</span>
          </div>
          <div class="actions">
            <button
              v-if="renamingSensorId !== sensor.id"
              class="text-action"
              type="button"
              data-action="rename-sensor"
              @click="startRenameSensor(sensor)"
            >
              {{ t('common.rename') }}
            </button>
          </div>
          <form
            v-if="renamingSensorId === sensor.id"
            @submit.prevent="saveRenameSensor(sensor)"
          >
            <label class="field">
              <span>{{ t('common.name') }}</span>
              <input
                v-model="renameName"
                name="sensor-rename"
                required
                autofocus
              >
            </label>
            <button
              class="btn btn-primary"
              type="submit"
            >
              {{ t('common.save') }}
            </button>
            <button
              class="btn"
              type="button"
              @click="renamingSensorId = ''"
            >
              {{ t('common.cancel') }}
            </button>
          </form>
        </li>
      </ul>
    </section>
    <section class="panel panel-accent">
      <h2>{{ t('devices.discover') }}</h2>
      <p class="help">
        {{ t('devices.discoverLead') }}
      </p>
      <button
        class="btn btn-primary"
        type="button"
        :disabled="discovering"
        @click="discover"
      >
        {{ discovering ? t('devices.searching') : t('devices.discover') }}
      </button>
      <p
        v-if="searched && !discovering && found.length === 0"
        class="empty"
      >
        <strong>{{ t('devices.noneFound') }}</strong>
      </p>
      <ul class="stack">
        <li
          v-for="item in found"
          :key="item.mac"
          class="card"
        >
          <div class="card-main">
            <strong>{{ modelLabel(item.model) }}</strong>
            <span class="meta">{{ item.ip }}</span>
          </div>
          <p
            v-if="item.locked"
            class="banner banner-alert"
          >
            {{ t('devices.locked') }}
          </p>
          <p
            v-else-if="alreadySaved(item)"
            class="meta"
          >
            {{ t('devices.already') }}
          </p>
          <form
            v-else
            class="found-add"
            @submit.prevent="addFound(item)"
          >
            <label class="field">
              <span>{{ t('devices.foundName') }}</span>
              <input
                v-model="foundNames[item.mac]"
                required
              >
            </label>
            <button
              class="btn btn-primary"
              type="submit"
            >
              {{ t('common.add') }}
            </button>
          </form>
        </li>
      </ul>
    </section>
    <form
      class="panel"
      @submit.prevent="joinWifi"
    >
      <h2>{{ t('devices.wifiTitle') }}</h2>
      <p class="help">
        {{ t('devices.wifiLead') }}
      </p>
      <ol class="steps">
        <li>
          <b>1</b><span>{{ t('devices.wifiStep1') }}</span>
        </li>
        <li>
          <b>2</b><span>{{ t('devices.wifiStep2') }}</span>
        </li>
        <li>
          <b>3</b><span>{{ t('devices.wifiStep3') }}</span>
        </li>
      </ol>
      <label class="field">
        <span>{{ t('devices.ssid') }}</span>
        <input
          v-model="ssid"
          name="home-ssid"
          autocomplete="off"
          required
        >
      </label>
      <label class="field">
        <span>{{ t('devices.wifiPassword') }}</span>
        <input
          v-model="wifiPassword"
          name="home-wifi-password"
          type="password"
          autocomplete="off"
        >
      </label>
      <label class="field">
        <span>{{ t('devices.security') }}</span>
        <select v-model.number="security">
          <option
            v-for="mode in [3, 4, 2, 1, 0]"
            :key="mode"
            :value="mode"
          >
            {{ t(`devices.security${mode}`) }}
          </option>
        </select>
      </label>
      <button
        class="btn btn-primary"
        type="submit"
        :disabled="provisioning"
      >
        {{ provisioning ? t('devices.joining') : t('devices.join') }}
      </button>
    </form>
    <form
      class="panel"
      @submit.prevent="addDevice"
    >
      <h2>{{ t('devices.manual') }}</h2>
      <label class="field">
        <span>{{ t('common.name') }}</span>
        <input
          v-model="name"
          name="device-name"
          required
        >
      </label>
      <label class="field">
        <span>{{ t('devices.ip') }}</span>
        <input
          v-model="ip"
          name="device-ip"
          inputmode="decimal"
          required
        >
      </label>
      <button
        class="btn btn-primary"
        type="submit"
      >
        {{ t('common.add') }}
      </button>
    </form>
  </main>
</template>
