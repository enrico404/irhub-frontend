<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  ApiError,
  cancelLearn,
  createRemote,
  deleteCode,
  deleteRemote,
  learnCode,
  updateDevice,
  updateRemote,
  listCodes,
  listDevices,
  listRemotes,
  sendCode,
  type Code,
  type Device,
  type Remote,
} from '../api'
import { useLiveRefresh } from '../live'

const { t, te } = useI18n()
const loading = ref(true)
const errorKey = ref('')
const noticeKey = ref('')
const devices = ref<Device[]>([])
const remotes = ref<Remote[]>([])
const codes = ref<Code[]>([])
const deviceId = ref('')
const remoteId = ref('')
const remoteName = ref('')
const renameName = ref('')
const deviceRename = ref('')
const buttonName = ref('')
const adding = ref(false)
const renaming = ref(false)
const renamingDevice = ref(false)
const busy = ref(false)
const listening = ref(false)
const confirmingCode = ref('')
const confirmingRemote = ref(false)

const selectedRemote = computed(() => remotes.value.find((item) => item.id === remoteId.value))
const selectedDevice = computed(() => devices.value.find((item) => item.id === deviceId.value))

function showError(error: unknown) {
  noticeKey.value = ''
  if (error instanceof ApiError && te(error.translationKey)) errorKey.value = error.translationKey
  else errorKey.value = 'errors.generic'
}

async function loadRemotes() {
  const listed = deviceId.value ? await listRemotes(deviceId.value) : []
  remotes.value = listed.filter((item) => item.icon !== 'climate')
  if (!remotes.value.some((item) => item.id === remoteId.value)) {
    remoteId.value = remotes.value[0]?.id ?? ''
  }
}

async function loadCodes() {
  codes.value = remoteId.value ? await listCodes(remoteId.value) : []
}

onMounted(async () => {
  try {
    devices.value = await listDevices()
    deviceId.value = devices.value[0]?.id ?? ''
    if (deviceId.value) {
      await loadRemotes()
      await loadCodes()
    }
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
})

watch(deviceId, async (id, previous) => {
  if (!id || id === previous || loading.value) return
  try {
    confirmingRemote.value = false
    renaming.value = false
    renamingDevice.value = false
    await loadRemotes()
    await loadCodes()
  } catch (error) {
    showError(error)
  }
})

watch(remoteId, async (id, previous) => {
  if (id === previous) return
  confirmingCode.value = ''
  confirmingRemote.value = false
  renaming.value = false
  try {
    await loadCodes()
  } catch (error) {
    showError(error)
  }
})

useLiveRefresh(async () => {
  const listed = await listDevices()
  devices.value = listed
  if (!listed.some((item) => item.id === deviceId.value)) {
    deviceId.value = listed[0]?.id ?? ''
  }
  await loadRemotes()
  await loadCodes()
}, {
  when: () => !busy.value && !listening.value && !confirmingRemote.value && !renaming.value && !renamingDevice.value && confirmingCode.value === '',
})

async function addRemote() {
  errorKey.value = ''
  try {
    const created = await createRemote(deviceId.value, remoteName.value.trim(), 'remote')
    remoteName.value = ''
    adding.value = false
    await loadRemotes()
    remoteId.value = created.id
  } catch (error) {
    showError(error)
  }
}

function openDeviceRename() {
  const current = selectedDevice.value
  if (!current || busy.value) return
  renaming.value = false
  adding.value = false
  confirmingRemote.value = false
  deviceRename.value = current.name
  renamingDevice.value = true
}

async function submitDeviceRename() {
  const current = selectedDevice.value
  const name = deviceRename.value.trim()
  if (!current || busy.value) return
  if (!name) {
    errorKey.value = 'errors.device.name'
    return
  }
  if (name === current.name) {
    renamingDevice.value = false
    return
  }
  errorKey.value = ''
  busy.value = true
  try {
    const updated = await updateDevice(current.id, name)
    devices.value = devices.value.map((item) =>
      item.id === updated.id ? { ...item, name: updated.name } : item,
    )
    renamingDevice.value = false
  } catch (error) {
    showError(error)
  } finally {
    busy.value = false
  }
}

function openRename() {
  const current = selectedRemote.value
  if (!current || busy.value) return
  confirmingRemote.value = false
  renamingDevice.value = false
  adding.value = false
  renameName.value = current.name
  renaming.value = true
}

async function submitRename() {
  const current = selectedRemote.value
  const name = renameName.value.trim()
  if (!current || busy.value) return
  if (!name) {
    errorKey.value = 'errors.remote.name'
    return
  }
  if (name === current.name) {
    renaming.value = false
    return
  }
  errorKey.value = ''
  busy.value = true
  try {
    const updated = await updateRemote(current.id, { name })
    remotes.value = remotes.value.map((item) =>
      item.id === updated.id ? { ...item, name: updated.name } : item,
    )
    renaming.value = false
  } catch (error) {
    showError(error)
  } finally {
    busy.value = false
  }
}

async function removeRemote() {
  if (!remoteId.value) return
  if (!confirmingRemote.value) {
    confirmingRemote.value = true
    return
  }
  errorKey.value = ''
  try {
    await deleteRemote(remoteId.value)
    confirmingRemote.value = false
    await loadRemotes()
    await loadCodes()
  } catch (error) {
    showError(error)
  }
}

async function learn() {
  if (!remoteId.value || busy.value) return
  const name = buttonName.value.trim()
  if (!name) return
  errorKey.value = ''
  noticeKey.value = 'keys.listening'
  busy.value = true
  listening.value = true
  const previous = codes.value.filter((code) => code.name === name).map((code) => code.id)
  try {
    const created = await learnCode(remoteId.value, name)
    for (const id of previous) {
      if (id !== created.id) await deleteCode(id)
    }
    buttonName.value = ''
    await loadCodes()
    noticeKey.value = 'keys.learned'
  } catch (error) {
    showError(error)
  } finally {
    listening.value = false
    busy.value = false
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

async function send(code: Code) {
  if (busy.value) return
  errorKey.value = ''
  noticeKey.value = ''
  busy.value = true
  try {
    await sendCode(code.id)
    noticeKey.value = 'keys.sent'
  } catch (error) {
    showError(error)
  } finally {
    busy.value = false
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
</script>

<template>
  <main class="screen">
    <header class="page-head">
      <p class="eyebrow">
        {{ t('app.eyebrow') }}
      </p>
      <h1>{{ t('keys.title') }}</h1>
      <p class="lead">
        {{ t('keys.lead') }}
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
      <strong>{{ t('keys.emptyDevices') }}</strong>
    </section>
    <template v-else-if="!loading">
      <div class="section-head">
        <p class="section-title">
          {{ t('remotes.device') }}
        </p>
      </div>
      <div
        class="chips"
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
        <button
          v-if="deviceId && !renamingDevice"
          class="text-action"
          type="button"
          data-action="rename-device"
          :disabled="busy"
          @click="openDeviceRename"
        >
          {{ t('common.rename') }}
        </button>
      </div>
      <form
        v-if="renamingDevice"
        class="panel"
        @submit.prevent="submitDeviceRename"
      >
        <label class="field">
          <span>{{ t('common.name') }}</span>
          <input
            v-model="deviceRename"
            name="device-name"
            required
            autofocus
          >
        </label>
        <button
          class="btn btn-primary"
          type="submit"
          :disabled="busy"
        >
          {{ t('common.save') }}
        </button>
        <button
          class="btn"
          type="button"
          :disabled="busy"
          @click="renamingDevice = false"
        >
          {{ t('common.cancel') }}
        </button>
      </form>
      <div
        class="chips"
        :aria-label="t('keys.title')"
      >
        <button
          v-for="remote in remotes"
          :key="remote.id"
          class="chip chip-button"
          :class="{ 'is-on': remote.id === remoteId }"
          type="button"
          @click="remoteId = remote.id"
        >
          {{ remote.name }}
        </button>
        <button
          class="chip chip-button"
          type="button"
          @click="adding = !adding"
        >
          {{ t('keys.add') }}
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
        <strong>{{ t('keys.emptyRemote') }}</strong>
      </p>
      <template v-else-if="selectedRemote">
        <section
          class="remote"
          :aria-label="selectedRemote.name"
        >
          <p class="remote-caption">
            <span class="caption-line">
              <span class="caption-name">{{ selectedRemote.name }}</span>
              <button
                v-if="!renaming"
                class="name-edit"
                type="button"
                data-action="rename-remote"
                :disabled="busy"
                @click="openRename"
              >
                {{ t('common.rename') }}
              </button>
            </span>
            <span>{{ t('keys.from') }} {{ selectedDevice?.name }}</span>
          </p>
          <form
            v-if="renaming"
            class="name-form"
            @submit.prevent="submitRename"
          >
            <label class="field">
              <span>{{ t('common.name') }}</span>
              <input
                v-model="renameName"
                name="remote-name"
                required
                autofocus
                :disabled="busy"
              >
            </label>
            <div class="name-form-actions">
              <button
                class="btn btn-primary"
                type="submit"
                :disabled="busy"
              >
                {{ t('common.save') }}
              </button>
              <button
                class="btn"
                type="button"
                :disabled="busy"
                @click="renaming = false"
              >
                {{ t('common.cancel') }}
              </button>
            </div>
          </form>
          <p
            v-if="codes.length === 0"
            class="lcd-follow"
          >
            {{ t('keys.emptyButtons') }}
          </p>
          <div
            v-else
            class="keypad"
          >
            <button
              v-for="code in codes"
              :key="code.id"
              class="remote-key"
              type="button"
              :disabled="busy"
              @click="send(code)"
            >
              {{ code.name }}
            </button>
          </div>
        </section>
        <section class="panel">
          <h2>{{ t('keys.learn') }}</h2>
          <form @submit.prevent="learn">
            <label class="field">
              <span>{{ t('keys.button') }}</span>
              <input
                v-model="buttonName"
                required
                :disabled="busy"
              >
            </label>
            <button
              class="btn btn-primary"
              type="submit"
              :disabled="busy"
            >
              {{ t('keys.learn') }}
            </button>
            <button
              v-if="listening"
              class="btn"
              type="button"
              @click="cancelListening"
            >
              {{ t('keys.cancel') }}
            </button>
          </form>
          <ul class="stack">
            <li
              v-for="code in codes"
              :key="code.id"
              class="card"
            >
              <div class="card-head">
                <strong>{{ code.name }}</strong>
                <button
                  class="btn btn-danger"
                  type="button"
                  @click="removeCode(code)"
                >
                  {{ confirmingCode === code.id ? t('common.confirmDelete') : t('common.delete') }}
                </button>
              </div>
            </li>
          </ul>
          <button
            class="btn btn-danger"
            type="button"
            @click="removeRemote"
          >
            {{ confirmingRemote ? t('common.confirmDelete') : t('keys.removeRemote') }}
          </button>
        </section>
      </template>
    </template>
  </main>
</template>
