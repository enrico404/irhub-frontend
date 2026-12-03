<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { installPlatform, runningInstalled, type InstallPlatform } from '../install'
import InstallGlyph from './InstallGlyph.vue'

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const ICONS = {
  ios: ['lines', 'share', 'home'],
  android: ['chrome', 'dots', 'install'],
  windows: ['browser', 'omnibox', 'menu'],
} as const

const props = defineProps<{ userAgent?: string; platformHint?: string; touchPoints?: number }>()
const { t } = useI18n()
const platform = ref<InstallPlatform | null>(null)
const installed = ref(false)
const open = ref(false)
const nativePrompt = ref<InstallPrompt | null>(null)
const steps = [1, 2, 3] as const

const visible = computed(() => platform.value !== null && !installed.value)

function readPlatform(): void {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string }; standalone?: boolean }
  const agent = props.userAgent ?? nav.userAgent
  const hint = props.platformHint ?? nav.userAgentData?.platform ?? ''
  const touches = props.touchPoints ?? nav.maxTouchPoints ?? 0
  platform.value = installPlatform(agent, hint, touches)
  const media = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false
  installed.value = runningInstalled(media, Boolean(nav.standalone))
  open.value =
    platform.value !== null && !installed.value && sessionStorage.getItem('irhub.install.closed') !== '1'
}

readPlatform()

function onBeforeInstall(event: Event): void {
  event.preventDefault()
  nativePrompt.value = event as InstallPrompt
  if (visible.value) open.value = true
}

function onInstalled(): void {
  installed.value = true
  open.value = false
  nativePrompt.value = null
}

async function installNow(): Promise<void> {
  const prompt = nativePrompt.value
  if (!prompt) return
  await prompt.prompt()
  const choice = await prompt.userChoice
  nativePrompt.value = null
  if (choice.outcome === 'accepted') onInstalled()
}

function close(): void {
  open.value = false
  sessionStorage.setItem('irhub.install.closed', '1')
}

onMounted(() => {
  readPlatform()
  window.addEventListener('beforeinstallprompt', onBeforeInstall)
  window.addEventListener('appinstalled', onInstalled)
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeinstallprompt', onBeforeInstall)
  window.removeEventListener('appinstalled', onInstalled)
})
</script>

<template>
  <div
    v-if="visible"
    class="install"
  >
    <button
      v-if="!open"
      class="install-chip btn btn-primary"
      type="button"
      @click="open = true"
    >
      {{ t('install.chip') }}
    </button>
    <div
      v-if="open"
      class="install-layer"
      @click.self="close"
    >
      <section
        class="install-card"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="`install-title-${platform}`"
        data-testid="install-guide"
        :data-platform="platform"
      >
        <header class="install-hero">
          <span class="install-mark">
            <svg
              viewBox="64 86 384 350"
              aria-hidden="true"
            >
              <rect
                x="72"
                y="94"
                width="368"
                height="140"
                rx="46"
                fill="currentColor"
              />
              <rect
                x="96"
                y="216"
                width="320"
                height="42"
                rx="21"
                fill="currentColor"
                opacity=".5"
              />
              <g
                fill="none"
                stroke="currentColor"
                stroke-linecap="round"
                stroke-width="20"
              >
                <path d="M216.2 315.4A52 52 0 0 0 295.8 315.4" />
                <path
                  d="M184 342.4A94 94 0 0 0 328 342.4"
                  opacity=".62"
                />
                <path
                  d="M151.8 369.4A136 136 0 0 0 360.2 369.4"
                  opacity=".38"
                />
              </g>
            </svg>
          </span>
          <div>
            <p class="eyebrow">
              {{ t(`install.${platform}Name`) }}
            </p>
            <h2 :id="`install-title-${platform}`">
              {{ t(`install.${platform}Title`) }}
            </h2>
          </div>
          <button
            class="install-x"
            type="button"
            :aria-label="t('install.close')"
            @click="close"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M7 7l10 10M17 7 7 17" />
            </svg>
          </button>
        </header>
        <div class="install-body">
          <p class="install-lead">
            {{ t(`install.${platform}Lead`) }}
          </p>
          <button
            v-if="nativePrompt"
            class="btn btn-primary install-now"
            type="button"
            @click="installNow"
          >
            {{ t('install.now') }}
          </button>
          <ol class="install-steps">
            <li
              v-for="step in steps"
              :key="step"
            >
              <span class="install-glyph">
                <InstallGlyph :name="ICONS[platform!][step - 1]" />
              </span>
              <span>
                <strong>{{ t(`install.${platform}${step}k`) }}</strong>
                {{ t(`install.${platform}${step}`) }}
              </span>
            </li>
          </ol>
          <button
            class="btn btn-ghost"
            type="button"
            @click="close"
          >
            {{ t('install.later') }}
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
