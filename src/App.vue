<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'

import InstallGuide from './components/InstallGuide.vue'
import NavIcon from './components/NavIcon.vue'

const { t } = useI18n()
const route = useRoute()
const moreOpen = ref(false)

const primary = [
  { to: '/', label: 'nav.home', icon: 'home' },
  { to: '/devices', label: 'nav.devices', icon: 'rm' },
  { to: '/remotes', label: 'nav.remotes', icon: 'climate' },
  { to: '/keys', label: 'nav.keys', icon: 'keys' },
] as const

const extra = [
  { to: '/log', label: 'nav.log', icon: 'log' },
  { to: '/routines', label: 'nav.routines', icon: 'clock' },
  { to: '/settings', label: 'nav.settings', icon: 'more' },
] as const

const moreCurrent = computed(() => extra.some((item) => item.to === route.path))
</script>

<template>
  <div
    class="shell"
    :class="{ 'is-menu': moreOpen }"
  >
    <nav
      class="dock"
      :aria-label="t('app.title')"
    >
      <p class="brand">
        <span>IR</span>Hub
      </p>
      <RouterLink
        v-for="item in primary"
        :key="item.to"
        :to="item.to"
      >
        <NavIcon :name="item.icon" />
        <span>{{ t(item.label) }}</span>
      </RouterLink>
      <button
        class="more-toggle"
        :class="{ 'is-current': moreCurrent || moreOpen }"
        type="button"
        :aria-expanded="moreOpen"
        @click="moreOpen = !moreOpen"
      >
        <NavIcon name="more" />
        <span>{{ t('nav.more') }}</span>
      </button>
      <RouterLink
        v-for="item in extra"
        :key="item.to"
        class="dock-extra"
        :to="item.to"
      >
        <NavIcon :name="item.icon" />
        <span>{{ t(item.label) }}</span>
      </RouterLink>
    </nav>
    <button
      v-if="moreOpen"
      class="scrim"
      type="button"
      :aria-label="t('nav.dismiss')"
      @click="moreOpen = false"
    />
    <div
      v-if="moreOpen"
      class="sheet"
    >
      <div class="sheet-head">
        <h2>{{ t('nav.sheetTitle') }}</h2>
        <button
          class="btn btn-ghost"
          type="button"
          @click="moreOpen = false"
        >
          {{ t('nav.close') }}
        </button>
      </div>
      <RouterLink
        v-for="item in extra"
        :key="item.to"
        :to="item.to"
        @click="moreOpen = false"
      >
        <NavIcon :name="item.icon" />
        <span>{{ t(item.label) }}</span>
      </RouterLink>
    </div>
    <div class="stage">
      <RouterView />
    </div>
    <InstallGuide />
  </div>
</template>
