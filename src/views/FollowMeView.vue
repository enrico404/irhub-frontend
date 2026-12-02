<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  ApiError,
  createLookupCodec,
  createManualSensor,
  createProfile,
  followStatus,
  listDevices,
  listProfiles,
  listSensors,
  pushReading,
  setProfileEnabled,
  type Device,
  type FollowProfile,
  type FollowStatus,
  type Sensor,
} from '../api'

const { t, te } = useI18n()
const loading = ref(true)
const errorKey = ref('')
const devices = ref<Device[]>([])
const sensors = ref<Sensor[]>([])
const profiles = ref<FollowProfile[]>([])
const statuses = ref<FollowStatus[]>([])
const deviceId = ref('')
const sensorId = ref('')
const sensorName = ref('')
const profileName = ref('Soggiorno')
const temperature = ref(21)
const frameHex = ref('')

function showError(error: unknown) {
  if (error instanceof ApiError && te(error.translationKey)) errorKey.value = error.translationKey
  else errorKey.value = 'errors.generic'
}

function stateFor(profile: FollowProfile): string {
  return statuses.value.find((item) => item.profile_id === profile.id)?.state ?? (profile.enabled ? 'running' : 'disabled')
}

async function reload() {
  const [deviceRows, sensorRows, profileRows, statusRows] = await Promise.all([
    listDevices(),
    listSensors(),
    listProfiles(),
    followStatus(),
  ])
  devices.value = deviceRows
  sensors.value = sensorRows
  profiles.value = profileRows
  statuses.value = statusRows
  if (!deviceId.value) deviceId.value = deviceRows[0]?.id ?? ''
  if (!sensorId.value) sensorId.value = sensorRows[0]?.id ?? ''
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

async function addSensor() {
  errorKey.value = ''
  try {
    const sensor = await createManualSensor(sensorName.value.trim())
    sensorName.value = ''
    await reload()
    sensorId.value = sensor.id
  } catch (error) {
    showError(error)
  }
}

async function saveReading() {
  errorKey.value = ''
  try {
    await pushReading(sensorId.value, Number(temperature.value))
  } catch (error) {
    showError(error)
  }
}

async function addProfile() {
  errorKey.value = ''
  try {
    const codec = await createLookupCodec(profileName.value.trim(), Number(temperature.value), frameHex.value.trim())
    await createProfile({
      name: profileName.value.trim(),
      deviceId: deviceId.value,
      sensorId: sensorId.value,
      codecId: codec.id,
    })
    frameHex.value = ''
    await reload()
  } catch (error) {
    showError(error)
  }
}

async function toggle(profile: FollowProfile) {
  errorKey.value = ''
  try {
    await setProfileEnabled(profile.id, !profile.enabled)
    await reload()
  } catch (error) {
    showError(error)
  }
}
</script>

<template>
  <main class="screen">
    <header class="page-head">
      <h1>{{ t('follow.title') }}</h1>
      <p class="help">
        {{ t('follow.help') }}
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
    <h2 class="section-title">
      {{ t('follow.profiles') }}
    </h2>
    <ul class="stack">
      <li
        v-for="profile in profiles"
        :key="profile.id"
        class="card"
      >
        <div class="card-head">
          <div class="card-main">
            <strong>{{ profile.name }}</strong>
            <span class="meta">{{ t('follow.state') }} {{ stateFor(profile) }} · {{ profile.mode }}</span>
          </div>
          <button
            class="btn"
            type="button"
            @click="toggle(profile)"
          >
            {{ profile.enabled ? t('common.disable') : t('common.enable') }}
          </button>
        </div>
      </li>
    </ul>
    <p
      v-if="!loading && profiles.length === 0"
      class="empty"
    >
      {{ t('common.empty') }}
    </p>
    <form
      class="panel"
      @submit.prevent="addSensor"
    >
      <h2>{{ t('follow.newSensor') }}</h2>
      <label class="field">
        <span>{{ t('follow.sensor') }}</span>
        <input
          v-model="sensorName"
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
    <section class="panel">
      <h2>{{ t('follow.newReading') }}</h2>
      <label class="field">
        <span>{{ t('follow.chooseSensor') }}</span>
        <select v-model="sensorId">
          <option
            v-for="sensor in sensors"
            :key="sensor.id"
            :value="sensor.id"
          >
            {{ sensor.name }}
          </option>
        </select>
      </label>
      <form @submit.prevent="saveReading">
        <label class="field">
          <span>{{ t('follow.temperature') }}</span>
          <input
            v-model.number="temperature"
            type="number"
            step="0.1"
            required
          >
        </label>
        <button
          class="btn"
          type="submit"
          :disabled="!sensorId"
        >
          {{ t('follow.reading') }}
        </button>
      </form>
    </section>
    <form
      class="panel"
      @submit.prevent="addProfile"
    >
      <h2>{{ t('follow.newProfile') }}</h2>
      <label class="field">
        <span>{{ t('devices.title') }}</span>
        <select
          v-model="deviceId"
          required
        >
          <option
            v-for="device in devices"
            :key="device.id"
            :value="device.id"
          >
            {{ device.name }}
          </option>
        </select>
      </label>
      <label class="field">
        <span>{{ t('common.name') }}</span>
        <input
          v-model="profileName"
          required
        >
      </label>
      <label class="field">
        <span>{{ t('follow.frame') }}</span>
        <input
          v-model="frameHex"
          required
          autocapitalize="off"
          spellcheck="false"
        >
      </label>
      <button
        class="btn btn-primary"
        type="submit"
        :disabled="!deviceId || !sensorId"
      >
        {{ t('follow.codec') }}
      </button>
    </form>
  </main>
</template>
