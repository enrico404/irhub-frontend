<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <main class="screen">
    <header class="page-head">
      <h1>{{ t('settings.title') }}</h1>
      <p class="lead">
        {{ t('settings.help') }}
      </p>
    </header>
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
