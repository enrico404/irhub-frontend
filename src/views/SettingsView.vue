<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { reconnectEvents } from '../events'
import { useSessionStore } from '../stores/session'

const { t } = useI18n()
const session = useSessionStore()
const draft = ref(session.token)
const saved = ref(false)

function save() {
  session.save(draft.value)
  draft.value = session.token
  saved.value = true
  reconnectEvents()
}
</script>

<template>
  <main class="screen">
    <header class="page-head">
      <h1>{{ t('settings.title') }}</h1>
      <p class="lead">
        {{ t('settings.help') }}
      </p>
    </header>
    <form @submit.prevent="save">
      <label class="field">
        <span>{{ t('settings.token') }}</span>
        <input
          v-model="draft"
          name="access-token"
          type="password"
          autocomplete="off"
          spellcheck="false"
        >
      </label>
      <p
        v-if="saved"
        role="status"
      >
        {{ t('settings.saved') }}
      </p>
      <button
        class="btn btn-primary"
        type="submit"
      >
        {{ t('settings.save') }}
      </button>
    </form>
    <section class="hero">
      <span class="label">{{ t('settings.ready') }}</span>
      <RouterLink
        class="btn btn-primary"
        to="/devices"
      >
        {{ t('settings.go') }}
      </RouterLink>
    </section>
  </main>
</template>
