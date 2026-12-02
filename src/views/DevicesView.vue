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
const confirmingId = ref('')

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
  if (confirmingId.value !== device.id) {
    confirmingId.value = device.id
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
          </div>
        </li>
      </ul>
    </section>
    <form
      class="panel"
      @submit.prevent="addDevice"
    >
      <h2>{{ t('common.add') }}</h2>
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
      <button
        class="btn btn-ghost"
        type="button"
        @click="discover"
      >
        {{ t('devices.discover') }}
      </button>
    </form>
    <ul class="stack">
      <li
        v-for="item in found"
        :key="item.mac"
        class="card"
      >
        <strong>{{ item.name }}</strong>
        <span class="meta">{{ item.ip }}</span>
        <span
          v-if="item.locked"
          class="banner banner-alert"
        >{{ t('devices.locked') }}</span>
      </li>
    </ul>
  </main>
</template>
