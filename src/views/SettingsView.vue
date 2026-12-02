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
    <header class="page-head">
      <h1>{{ t('settings.title') }}</h1>
      <p class="help">
        {{ t('settings.help') }}
      </p>
    </header>
    <form
      class="panel"
      @submit.prevent="save"
    >
      <label class="field">
        <span>{{ t('settings.token') }}</span>
        <input
          v-model="draft"
          name="access-token"
          autocomplete="off"
        >
      </label>
      <button
        class="btn btn-primary"
        type="submit"
      >
        {{ t('common.save') }}
      </button>
    </form>
    <p
      v-if="saved"
      class="banner"
      role="status"
    >
      {{ t('settings.saved') }}
    </p>
  </main>
</template>
