<script setup lang="ts">
defineProps<{
  name: 'home' | 'rm' | 'keys' | 'climate' | 'clock' | 'feel' | 'log' | 'more'
}>()
</script>

<template>
  <svg
    class="icon"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path
      v-if="name === 'home'"
      d="M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"
    />
    <path
      v-else-if="name === 'rm'"
      d="M8 4h8a2 2 0 0 1 2 2v14H6V6a2 2 0 0 1 2-2zm4 4v4m-2 4h4"
    />
    <path
      v-else-if="name === 'keys'"
      d="M7 7h4v4H7zM13 7h4v4h-4zM7 13h4v4H7zM13 13h4v4h-4z"
    />
    <path
      v-else-if="name === 'climate'"
      d="M12 3v4M12 17v4M5 12H3M21 12h-2M7 7l-1.5-1.5M18.5 18.5 17 17M7 17l-1.5 1.5M18.5 5.5 17 7M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"
    />
    <path
      v-else-if="name === 'clock'"
      d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-13v5l3 2"
    />
    <path
      v-else-if="name === 'feel'"
      d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z"
    />
    <path
      v-else-if="name === 'log'"
      d="M6 5h12v14H6zM9 9h6M9 13h6M9 17h3"
    />
    <path
      v-else
      d="M6 7h12M6 12h12M6 17h12"
    />
  </svg>
</template>
