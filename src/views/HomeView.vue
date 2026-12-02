<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { fetchHealth } from '../api'

const { t } = useI18n()
const loading = ref(true)
const error = ref(false)
const status = ref('')

onMounted(async () => {
  try {
    const body = await fetchHealth()
    status.value = typeof body.status === 'string' ? body.status : ''
  } catch {
    error.value = true
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <main class="screen">
    <h1>{{ t('app.title') }}</h1>
    <p class="health">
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
        data-testid="health-status"
        role="status"
      >{{ status }}</span>
    </p>
  </main>
</template>
