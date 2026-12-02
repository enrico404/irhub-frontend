<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <div class="app">
    <RouterView />
    <nav class="tabbar">
      <RouterLink to="/">
        {{ t('nav.home') }}
      </RouterLink>
      <RouterLink to="/devices">
        {{ t('nav.devices') }}
      </RouterLink>
      <RouterLink to="/remotes">
        {{ t('nav.remotes') }}
      </RouterLink>
      <RouterLink to="/routines">
        {{ t('nav.routines') }}
      </RouterLink>
      <RouterLink to="/follow-me">
        {{ t('nav.follow') }}
      </RouterLink>
      <RouterLink to="/log">
        {{ t('nav.log') }}
      </RouterLink>
      <RouterLink to="/settings">
        {{ t('nav.settings') }}
      </RouterLink>
    </nav>
  </div>
</template>
