<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'

import {
  fetchHealth,
  listClimateRemotes,
  listDevices,
  listEvents,
  listSensors,
  type Device,
  type EventRow,
  type Remote,
  type Sensor,
} from '../api'
import { RECENT_EVENTS, describeEvent } from '../eventText'
import { useLiveRefresh } from '../live'

const { t, te } = useI18n()
const loading = ref(true)
const error = ref(false)
const status = ref('')
const events = ref<EventRow[]>([])
const devices = ref<Device[]>([])
const sensors = ref<Sensor[]>([])
const remotes = ref<Remote[]>([])

const names = computed(() => ({
  devices: devices.value,
  sensors: sensors.value,
  remotes: remotes.value,
}))

function phrase(event: EventRow): string {
  return describeEvent(event, names.value, t, te)
}

function levelLabel(level: string): string {
  if (level === 'ERROR') return 'Errore'
  if (level === 'WARNING') return 'Attenzione'
  return 'Info'
}

function when(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('it-IT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function refresh(initial = false): Promise<void> {
  try {
    const body = await fetchHealth()
    status.value = typeof body.status === 'string' ? body.status : ''
    error.value = false
  } catch {
    if (initial) error.value = true
  } finally {
    if (initial) loading.value = false
  }
  try {
    const [rows, loadedDevices, loadedSensors] = await Promise.all([
      listEvents(RECENT_EVENTS),
      listDevices(),
      listSensors(),
    ])
    events.value = Array.isArray(rows) ? rows.slice(0, RECENT_EVENTS) : []
    if (Array.isArray(loadedDevices)) devices.value = loadedDevices
    if (Array.isArray(loadedSensors)) sensors.value = loadedSensors
    remotes.value = await listClimateRemotes(devices.value.map((device) => device.id))
  } catch {
    if (initial) events.value = []
  }
}

onMounted(() => void refresh(true))
useLiveRefresh(() => refresh(false))
</script>

<template>
  <main class="screen">
    <header class="page-head">
      <p class="eyebrow">
        {{ t('app.eyebrow') }}
      </p>
      <h1>{{ t('app.title') }}</h1>
      <p class="lead">
        {{ t('home.lead') }}
      </p>
    </header>
    <section class="hero">
      <span class="label">{{ t('health.label') }}</span>
      <span
        v-if="loading"
        class="value"
        role="status"
      >{{ t('health.loading') }}</span>
      <span
        v-else-if="error"
        class="value"
        role="alert"
      >{{ t('health.unreachable') }}</span>
      <span
        v-else
        class="value"
        role="status"
      ><i
        class="dot"
        aria-hidden="true"
      />{{ status === 'ok' ? t('health.ready') : status }}<span
        class="sr-only"
        data-testid="health-status"
      >{{ status }}</span></span>
    </section>
    <nav
      class="launch"
      :aria-label="t('home.sections')"
    >
      <RouterLink
        class="launch-main"
        to="/devices"
      >
        <span>{{ t('home.startKicker') }}</span>
        <strong>{{ t('home.start') }}</strong>
      </RouterLink>
      <RouterLink to="/remotes">
        <span>Condizionatore</span>
        <strong>{{ t('nav.remotes') }}</strong>
      </RouterLink>
      <RouterLink to="/routines">
        <span>Orari</span>
        <strong>{{ t('nav.routines') }}</strong>
      </RouterLink>
      <RouterLink to="/keys">
        <span>TV e altro</span>
        <strong>{{ t('nav.keys') }}</strong>
      </RouterLink>
    </nav>
    <h2 class="section-title">
      {{ t('home.recent') }}
    </h2>
    <p
      v-if="!loading && events.length === 0"
      class="empty"
    >
      {{ t('common.empty') }}
    </p>
    <ul
      v-else-if="events.length > 0"
      class="stack"
    >
      <li
        v-for="event in events"
        :key="event.id"
        class="card"
      >
        <span
          class="chip"
          :data-level="event.level"
        >{{ levelLabel(event.level) }}</span>
        <strong>{{ phrase(event) }}</strong>
        <span class="meta">{{ when(event.logged_at) }} · {{ event.category }}</span>
      </li>
    </ul>
  </main>
</template>
