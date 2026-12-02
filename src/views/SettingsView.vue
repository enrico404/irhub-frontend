<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useSessionStore } from '../stores/session'

const { t } = useI18n()
const session = useSessionStore()
const draft = ref(session.token)
const saved = ref(false)

function save() {
  session.save(draft.value)
  saved.value = true
}
</script>

<template>
  <main class="screen">
    <h1>{{ t('settings.title') }}</h1>
    <p>{{ t('settings.help') }}</p>
    <form @submit.prevent="save">
      <label>
        {{ t('settings.token') }}
        <input
          v-model="draft"
          name="access-token"
          autocomplete="off"
        >
      </label>
      <button type="submit">
        {{ t('common.save') }}
      </button>
    </form>
    <p
      v-if="saved"
      role="status"
    >
      {{ t('settings.saved') }}
    </p>
  </main>
</template>
