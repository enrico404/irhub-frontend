<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { fetchHealth, listEvents, type EventRow } from '../api'

const { t } = useI18n()
const loading = ref(true)
const error = ref(false)
const status = ref('')
const events = ref<EventRow[]>([])

const shortcuts = [
  { to: '/routines', label: 'routines.title' },
  { to: '/log', label: 'log.title' },
  { to: '/settings', label: 'settings.title' },
] as const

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

onMounted(async () => {
  try {
    const body = await fetchHealth()
    status.value = typeof body.status === 'string' ? body.status : ''
  } catch {
    error.value = true
  } finally {
    loading.value = false
  }
  try {
    const rows = await listEvents()
    events.value = Array.isArray(rows) ? rows.slice(0, 4) : []
  } catch {
    events.value = []
  }
})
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
      /><span data-testid="health-status">{{ status }}</span></span>
    </section>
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
        >{{ event.level }}</span>
        <strong>{{ event.message }}</strong>
        <span class="meta">{{ when(event.logged_at) }} · {{ event.category }}</span>
      </li>
    </ul>
    <nav
      class="chips"
      :aria-label="t('home.sections')"
    >
      <RouterLink
        v-for="item in shortcuts"
        :key="item.to"
        :to="item.to"
      >
        {{ t(item.label) }}
      </RouterLink>
    </nav>
  </main>
</template>
