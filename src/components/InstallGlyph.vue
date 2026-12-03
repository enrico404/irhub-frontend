<script setup lang="ts">
defineProps<{ name: 'lines' | 'safari' | 'share' | 'home' | 'chrome' | 'dots' | 'install' | 'browser' | 'omnibox' | 'menu' }>()
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <template v-if="name === 'lines'">
      <path d="M5 7.5h14M5 12h14M5 16.5h14" />
    </template>
    <template v-else-if="name === 'safari'">
      <circle
        cx="12"
        cy="12"
        r="8"
      />
      <path d="M14.8 9.2 10.6 10.6 9.2 14.8 13.4 13.4z" />
    </template>
    <template v-else-if="name === 'share'">
      <path d="M12 13.5V4.5" />
      <path d="M8.5 7.5 12 4l3.5 3.5" />
      <path d="M7 11.5V18a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 17 18v-6.5" />
    </template>
    <template v-else-if="name === 'home'">
      <rect
        x="5"
        y="5"
        width="14"
        height="14"
        rx="3.5"
      />
      <path d="M12 8.5v7M8.5 12h7" />
    </template>
    <template v-else-if="name === 'chrome'">
      <circle
        cx="12"
        cy="12"
        r="8"
      />
      <circle
        cx="12"
        cy="12"
        r="3"
      />
    </template>
    <template v-else-if="name === 'dots'">
      <circle
        cx="12"
        cy="6.5"
        r="1.2"
        fill="currentColor"
        stroke="none"
      />
      <circle
        cx="12"
        cy="12"
        r="1.2"
        fill="currentColor"
        stroke="none"
      />
      <circle
        cx="12"
        cy="17.5"
        r="1.2"
        fill="currentColor"
        stroke="none"
      />
    </template>
    <template v-else-if="name === 'install'">
      <path d="M12 5v9" />
      <path d="M8.5 11.5 12 15l3.5-3.5" />
      <path d="M6 18.5h12" />
    </template>
    <template v-else-if="name === 'browser'">
      <rect
        x="4"
        y="5"
        width="16"
        height="14"
        rx="2"
      />
      <path d="M4 9h16" />
    </template>
    <template v-else-if="name === 'omnibox'">
      <rect
        x="3.5"
        y="8"
        width="17"
        height="8"
        rx="4"
      />
      <path d="M16.2 10.2v3.6M14.6 12h3.2" />
    </template>
    <template v-else>
      <circle
        cx="6"
        cy="8"
        r="1.1"
        fill="currentColor"
        stroke="none"
      />
      <circle
        cx="12"
        cy="8"
        r="1.1"
        fill="currentColor"
        stroke="none"
      />
      <circle
        cx="18"
        cy="8"
        r="1.1"
        fill="currentColor"
        stroke="none"
      />
      <path d="M6 13.5h12M8 17h8" />
    </template>
  </svg>
</template>
