<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { Choice, ClimateFunction, StepDraft } from '../routineForm'

const props = defineProps<{
  step: StepDraft
  remotes: Choice[]
  buttons: Record<string, string[]>
  climates: Choice[]
  profiles: Choice[]
  index: number
  movable?: boolean
}>()

const emit = defineEmits<{
  update: [index: number, patch: Partial<StepDraft>]
  remove: [index: number]
  move: [index: number, delta: number]
}>()
const { t } = useI18n()

const remoteButtons = computed(() => props.buttons[props.step.remoteId] ?? [])

function set<K extends keyof StepDraft>(key: K, value: StepDraft[K]): void {
  emit('update', props.index, { [key]: value } as Partial<StepDraft>)
}

function setKind(value: StepDraft['kind']): void {
  emit('update', props.index, { kind: value })
}

function setRemote(value: string): void {
  emit('update', props.index, { remoteId: value, name: '' })
}

/** Switching to a learned key clears the button, so a stale name never rides along. */
function setClimateFunction(value: ClimateFunction): void {
  emit('update', props.index, {
    climateFunction: value,
    ...(value === 'button' ? { thenFollow: false } : { name: '' }),
  })
}
</script>

<template>
  <fieldset class="action-row">
    <legend class="sr-only">
      {{ t('routines.actionKind') }}
    </legend>
    <div class="action-head">
      <label class="field">
        <span>{{ t('routines.actionKind') }}</span>
        <select
          :value="step.kind"
          @change="setKind(($event.target as HTMLSelectElement).value as StepDraft['kind'])"
        >
          <option value="remote">
            {{ t('routines.kindRemote') }}
          </option>
          <option value="climate">
            {{ t('routines.kindClimate') }}
          </option>
          <option value="follow">
            {{ t('routines.kindFollow') }}
          </option>
          <option value="wait">
            {{ t('routines.kindWait') }}
          </option>
        </select>
      </label>
      <div class="action-tools">
        <button
          class="btn btn-ghost btn-icon"
          type="button"
          :disabled="!movable || index === 0"
          :aria-label="t('routines.moveUp')"
          @click="emit('move', index, -1)"
        >
          ↑
        </button>
        <button
          class="btn btn-ghost btn-icon"
          type="button"
          :disabled="!movable"
          :aria-label="t('routines.moveDown')"
          @click="emit('move', index, 1)"
        >
          ↓
        </button>
        <button
          class="btn btn-ghost btn-icon"
          type="button"
          :aria-label="t('routines.removeAction')"
          @click="emit('remove', index)"
        >
          ×
        </button>
      </div>
    </div>

    <template v-if="step.kind === 'remote'">
      <label class="field">
        <span>{{ t('routines.remote') }}</span>
        <select
          :value="step.remoteId"
          @change="setRemote(($event.target as HTMLSelectElement).value)"
        >
          <option value="">
            {{ t('routines.chooseRemote') }}
          </option>
          <option
            v-for="remote in remotes"
            :key="remote.id"
            :value="remote.id"
          >
            {{ remote.label }}
          </option>
        </select>
      </label>
      <label class="field">
        <span>{{ t('routines.button') }}</span>
        <select
          :value="step.name"
          :disabled="remoteButtons.length === 0"
          @change="set('name', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">
            {{ !step.remoteId ? t('routines.chooseRemoteFirst') : remoteButtons.length ? t('routines.chooseButton') : t('routines.noButton') }}
          </option>
          <option
            v-for="name in remoteButtons"
            :key="name"
            :value="name"
          >
            {{ name }}
          </option>
        </select>
      </label>
    </template>

    <template v-else-if="step.kind === 'climate'">
      <label class="field">
        <span>{{ t('routines.climate') }}</span>
        <select
          :value="step.remoteId"
          @change="setRemote(($event.target as HTMLSelectElement).value)"
        >
          <option value="">
            {{ t('routines.chooseClimate') }}
          </option>
          <option
            v-for="remote in climates"
            :key="remote.id"
            :value="remote.id"
          >
            {{ remote.label }}
          </option>
        </select>
      </label>

      <label class="field">
        <span>{{ t('routines.climateFunction') }}</span>
        <select
          :value="step.climateFunction"
          @change="setClimateFunction(($event.target as HTMLSelectElement).value as ClimateFunction)"
        >
          <option value="temperature">
            {{ t('routines.climateDegrees') }}
          </option>
          <option value="step">
            {{ t('routines.climateStep') }}
          </option>
          <option
            value="button"
            :disabled="remoteButtons.length === 0"
          >
            {{ remoteButtons.length === 0 ? t('routines.noClimateButton') : t('routines.climateButton') }}
          </option>
        </select>
      </label>

      <template v-if="step.climateFunction === 'button'">
        <label class="field">
          <span>{{ t('routines.button') }}</span>
          <select
            :value="step.name"
            :disabled="remoteButtons.length === 0"
            @change="set('name', ($event.target as HTMLSelectElement).value)"
          >
            <option value="">
              {{ !step.remoteId ? t('routines.chooseRemoteFirst') : remoteButtons.length ? t('routines.chooseButton') : t('routines.noButton') }}
            </option>
            <option
              v-for="name in remoteButtons"
              :key="name"
              :value="name"
            >
              {{ name }}
            </option>
          </select>
        </label>
      </template>

      <template v-else-if="step.climateFunction === 'step'">
        <label class="field">
          <span>{{ t('routines.climateStepDirection') }}</span>
          <select
            :value="String(step.deltaC)"
            @change="set('deltaC', Number(($event.target as HTMLSelectElement).value) < 0 ? -1 : 1)"
          >
            <option value="1">
              {{ t('routines.climateStepUp') }}
            </option>
            <option value="-1">
              {{ t('routines.climateStepDown') }}
            </option>
          </select>
        </label>
        <p class="help">
          {{ t('routines.climateStepHint') }}
        </p>
      </template>

      <template v-else>
        <label class="field">
          <span>{{ t('routines.degrees') }}</span>
          <input
            :value="step.temperature"
            type="number"
            min="17"
            max="30"
            step="1"
            @input="set('temperature', Number(($event.target as HTMLInputElement).value))"
          >
        </label>
        <label
          v-if="profiles.length > 0"
          class="check-row"
        >
          <input
            :checked="step.thenFollow"
            type="checkbox"
            @change="set('thenFollow', ($event.target as HTMLInputElement).checked)"
          >
          <span>{{ t('routines.thenFollow') }}</span>
        </label>
        <p
          v-else
          class="help"
        >
          {{ t('routines.thenFollowMissing') }}
        </p>
      </template>
    </template>

    <template v-else-if="step.kind === 'follow'">
      <label class="field">
        <span>{{ t('routines.followProfile') }}</span>
        <select
          :value="step.profileId"
          @change="set('profileId', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">
            {{ t('routines.chooseProfile') }}
          </option>
          <option
            v-for="profile in profiles"
            :key="profile.id"
            :value="profile.id"
          >
            {{ profile.label }}
          </option>
        </select>
      </label>
      <label class="field">
        <span>{{ t('routines.followState') }}</span>
        <select
          :value="step.followOn ? 'on' : 'off'"
          @change="set('followOn', ($event.target as HTMLSelectElement).value === 'on')"
        >
          <option value="on">
            {{ t('routines.followOn') }}
          </option>
          <option value="off">
            {{ t('routines.followOff') }}
          </option>
        </select>
      </label>
    </template>

    <label
      v-else
      class="field"
    >
      <span>{{ t('routines.waitSeconds') }}</span>
      <input
        :value="step.seconds"
        type="number"
        min="1"
        max="300"
        step="1"
        @input="set('seconds', Number(($event.target as HTMLInputElement).value))"
      >
    </label>
  </fieldset>
</template>
