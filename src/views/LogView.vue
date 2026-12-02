<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError, listEvents, type EventRow } from '../api'

const { t, te } = useI18n()
const loading = ref(true)
const errorKey = ref('')
const events = ref<EventRow[]>([])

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
    events.value = await listEvents()
  } catch (error) {
    errorKey.value = error instanceof ApiError && te(error.translationKey) ? error.translationKey : 'errors.generic'
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <main class="screen">
    <header class="page-head">
      <h1>{{ t('log.title') }}</h1>
    </header>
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
      v-else-if="events.length === 0"
      class="empty"
    >
      {{ t('common.empty') }}
    </p>
    <ul
      v-else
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
  </main>
</template>
