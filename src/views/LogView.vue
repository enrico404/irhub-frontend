<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  ApiError,
  listClimateRemotes,
  listDevices,
  listEvents,
  listSensors,
  type Device,
  type EventRow,
  type Remote,
  type Sensor,
} from '../api'
import { describeEvent } from '../eventText'
import { useLiveRefresh } from '../live'

const FILTERS = ['all', 'errors', 'sensor', 'device', 'learn', 'follow', 'send'] as const
type Filter = (typeof FILTERS)[number]

const { t, te } = useI18n()
const loading = ref(true)
const errorKey = ref('')
const events = ref<EventRow[]>([])
const devices = ref<Device[]>([])
const sensors = ref<Sensor[]>([])
const remotes = ref<Remote[]>([])
const filter = ref<Filter>('all')

const names = computed(() => ({
  devices: devices.value,
  sensors: sensors.value,
  remotes: remotes.value,
}))

const visible = computed(() =>
  events.value.filter((event) => {
    if (filter.value === 'all') return true
    if (filter.value === 'errors') return event.level === 'ERROR' || event.level === 'WARNING'
    return event.category === filter.value || event.message.startsWith(`${filter.value}.`)
  }),
)

function when(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('it-IT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function phrase(event: EventRow): string {
  return describeEvent(event, names.value, t, te)
}

function detail(event: EventRow): string {
  const data = event.data ?? {}
  const bits: string[] = []
  if (typeof data.humidity_pct === 'number') bits.push(`${data.humidity_pct}%`)
  if (typeof data.timeout_seconds === 'number') bits.push(`${data.timeout_seconds}s`)
  return bits.join(' · ')
}

async function refresh(initial = false) {
  try {
    const [nextEvents, nextDevices, nextSensors] = await Promise.all([
      listEvents(),
      listDevices(),
      listSensors(),
    ])
    events.value = Array.isArray(nextEvents) ? nextEvents : []
    devices.value = Array.isArray(nextDevices) ? nextDevices : []
    sensors.value = Array.isArray(nextSensors) ? nextSensors : []
    remotes.value = await listClimateRemotes(devices.value.map((device) => device.id))
    errorKey.value = ''
  } catch (error) {
    if (initial || events.value.length === 0) {
      errorKey.value = error instanceof ApiError && te(error.translationKey) ? error.translationKey : 'errors.generic'
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => void refresh(true))
useLiveRefresh(() => refresh(false), { intervalMs: 5000 })
</script>

<template>
  <main class="screen">
    <header class="page-head">
      <p class="eyebrow">
        {{ t('app.eyebrow') }}
      </p>
      <h1>{{ t('log.title') }}</h1>
      <p class="lead">
        {{ t('log.lead') }}
      </p>
    </header>
    <div
      class="chips"
      role="tablist"
      :aria-label="t('log.title')"
    >
      <button
        v-for="item in FILTERS"
        :key="item"
        class="chip chip-button"
        :class="{ 'is-on': filter === item }"
        type="button"
        role="tab"
        :aria-selected="filter === item"
        @click="filter = item"
      >
        {{ t(`log.${item}`) }}
      </button>
    </div>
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
    <p
      v-else-if="visible.length === 0"
      class="empty"
    >
      <strong>{{ t('common.empty') }}</strong>
      <span>{{ t('log.emptyHint') }}</span>
    </p>
    <ol
      v-else
      class="log-list"
    >
      <li
        v-for="event in visible"
        :key="event.id"
      >
        <time :datetime="event.logged_at">{{ when(event.logged_at) }}</time>
        <div>
          <span
            class="chip"
            :data-level="event.level"
          >{{ event.level }}</span>
          <strong>{{ phrase(event) }}</strong>
          <span
            v-if="detail(event)"
            class="meta"
          >{{ detail(event) }}</span>
        </div>
      </li>
    </ol>
  </main>
</template>
