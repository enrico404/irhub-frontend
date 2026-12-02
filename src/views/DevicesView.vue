<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  ApiError,
  createDevice,
  deleteDevice,
  discoverDevices,
  listDevices,
  testDevice,
  type Device,
  type DiscoveredDevice,
} from '../api'

const { t, te } = useI18n()
const loading = ref(true)
const errorKey = ref('')
const notice = ref('')
const devices = ref<Device[]>([])
const found = ref<DiscoveredDevice[]>([])
const name = ref('')
const ip = ref('')

function showError(error: unknown) {
  notice.value = ''
  if (error instanceof ApiError && te(error.translationKey)) errorKey.value = error.translationKey
  else errorKey.value = 'errors.generic'
}

async function reload() {
  devices.value = await listDevices()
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
  try {
    found.value = await discoverDevices()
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
  errorKey.value = ''
  try {
    await deleteDevice(device.id)
    await reload()
  } catch (error) {
    showError(error)
  }
}
</script>

<template>
  <main class="screen">
    <h1>{{ t('devices.title') }}</h1>
    <p
      v-if="loading"
      role="status"
    >
      {{ t('common.loading') }}
    </p>
    <p
      v-else-if="errorKey"
      role="alert"
    >
      {{ t(errorKey) }}
    </p>
    <p
      v-else-if="devices.length === 0"
      data-testid="devices-empty"
    >
      {{ t('common.empty') }}
    </p>
    <p
      v-if="notice"
      role="status"
    >
      {{ notice }}
    </p>
    <ul>
      <li
        v-for="device in devices"
        :key="device.id"
      >
        <span>{{ device.name }} · {{ device.ip }}</span>
        <button
          type="button"
          @click="check(device)"
        >
          {{ t('devices.test') }}
        </button>
        <button
          type="button"
          @click="remove(device)"
        >
          {{ t('common.delete') }}
        </button>
      </li>
    </ul>
    <form @submit.prevent="addDevice">
      <label>
        {{ t('common.name') }}
        <input
          v-model="name"
          name="device-name"
          required
        >
      </label>
      <label>
        {{ t('devices.ip') }}
        <input
          v-model="ip"
          name="device-ip"
          required
        >
      </label>
      <button type="submit">
        {{ t('common.add') }}
      </button>
    </form>
    <button
      type="button"
      @click="discover"
    >
      {{ t('devices.discover') }}
    </button>
    <ul>
      <li
        v-for="item in found"
        :key="item.mac"
      >
        {{ item.name }} · {{ item.ip }}
        <span v-if="item.locked">{{ t('devices.locked') }}</span>
      </li>
    </ul>
  </main>
</template>
