<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  ApiError,
  createRemote,
  learnCode,
  listCodes,
  listDevices,
  listRemotes,
  sendCode,
  type Code,
  type Device,
  type Remote,
} from '../api'

const { t, te } = useI18n()
const loading = ref(true)
const errorKey = ref('')
const devices = ref<Device[]>([])
const remotes = ref<Remote[]>([])
const codes = ref<Code[]>([])
const deviceId = ref('')
const remoteId = ref('')
const remoteName = ref('')
const codeName = ref('')

function showError(error: unknown) {
  if (error instanceof ApiError && te(error.translationKey)) errorKey.value = error.translationKey
  else errorKey.value = 'errors.generic'
}

async function loadRemotes() {
  remotes.value = deviceId.value ? await listRemotes(deviceId.value) : []
  remoteId.value = remotes.value[0]?.id ?? ''
}

async function loadCodes() {
  codes.value = remoteId.value ? await listCodes(remoteId.value) : []
}

onMounted(async () => {
  try {
    devices.value = await listDevices()
    deviceId.value = devices.value[0]?.id ?? ''
    await loadRemotes()
    await loadCodes()
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
})

watch(deviceId, async () => {
  try {
    await loadRemotes()
    await loadCodes()
  } catch (error) {
    showError(error)
  }
})

watch(remoteId, async () => {
  try {
    await loadCodes()
  } catch (error) {
    showError(error)
  }
})

async function addRemote() {
  errorKey.value = ''
  try {
    await createRemote(deviceId.value, remoteName.value.trim())
    remoteName.value = ''
    await loadRemotes()
  } catch (error) {
    showError(error)
  }
}

async function learn() {
  errorKey.value = ''
  try {
    await learnCode(remoteId.value, codeName.value.trim())
    codeName.value = ''
    await loadCodes()
  } catch (error) {
    showError(error)
  }
}

async function send(code: Code) {
  errorKey.value = ''
  try {
    await sendCode(code.id)
  } catch (error) {
    showError(error)
  }
}
</script>

<template>
  <main class="screen">
    <h1>{{ t('remotes.title') }}</h1>
    <p
      v-if="loading"
      role="status"
    >
      {{ t('common.loading') }}
    </p>
    <p
      v-if="errorKey"
      role="alert"
    >
      {{ t(errorKey) }}
    </p>
    <label>
      {{ t('remotes.device') }}
      <select v-model="deviceId">
        <option
          v-for="device in devices"
          :key="device.id"
          :value="device.id"
        >
          {{ device.name }}
        </option>
      </select>
    </label>
    <form @submit.prevent="addRemote">
      <label>
        {{ t('remotes.newRemote') }}
        <input
          v-model="remoteName"
          required
        >
      </label>
      <button
        type="submit"
        :disabled="!deviceId"
      >
        {{ t('common.add') }}
      </button>
    </form>
    <label>
      {{ t('remotes.remote') }}
      <select v-model="remoteId">
        <option
          v-for="remote in remotes"
          :key="remote.id"
          :value="remote.id"
        >
          {{ remote.name }}
        </option>
      </select>
    </label>
    <form @submit.prevent="learn">
      <label>
        {{ t('remotes.learn') }}
        <input
          v-model="codeName"
          required
        >
      </label>
      <button
        type="submit"
        :disabled="!remoteId"
      >
        {{ t('remotes.learn') }}
      </button>
    </form>
    <ul>
      <li
        v-for="code in codes"
        :key="code.id"
      >
        <span>{{ code.name }}</span>
        <button
          type="button"
          @click="send(code)"
        >
          {{ t('common.send') }}
        </button>
      </li>
    </ul>
    <p v-if="!loading && codes.length === 0">
      {{ t('common.empty') }}
    </p>
  </main>
</template>
