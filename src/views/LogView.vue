<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError, listEvents, type EventRow } from '../api'

const { t, te } = useI18n()
const loading = ref(true)
const errorKey = ref('')
const events = ref<EventRow[]>([])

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
    <h1>{{ t('log.title') }}</h1>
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
    <p v-else-if="events.length === 0">
      {{ t('common.empty') }}
    </p>
    <ul v-else>
      <li
        v-for="event in events"
        :key="event.id"
      >
        <span>{{ event.level }} · {{ event.category }} · {{ event.message }}</span>
      </li>
    </ul>
  </main>
</template>
