<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError, createRoutine, deleteRoutine, listRoutines, type Routine } from '../api'

const { t, te } = useI18n()
const loading = ref(true)
const errorKey = ref('')
const routines = ref<Routine[]>([])
const name = ref('')
const hour = ref(12)
const minute = ref(0)
const codeId = ref('')
const days = ref<number[]>([0, 1, 2, 3, 4])
const weekdayNumbers = [0, 1, 2, 3, 4, 5, 6]
const confirmingId = ref('')

function showError(error: unknown) {
  if (error instanceof ApiError && te(error.translationKey)) errorKey.value = error.translationKey
  else errorKey.value = 'errors.generic'
}

async function reload() {
  routines.value = await listRoutines()
}

onMounted(async () => {
  try {
    await reload()
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
})

async function addRoutine() {
  errorKey.value = ''
  try {
    await createRoutine({
      name: name.value.trim(),
      hour: Number(hour.value),
      minute: Number(minute.value),
      weekdays: [...days.value].sort(),
      codeId: codeId.value.trim(),
    })
    name.value = ''
    codeId.value = ''
    await reload()
  } catch (error) {
    showError(error)
  }
}

async function remove(routine: Routine) {
  if (confirmingId.value !== routine.id) {
    confirmingId.value = routine.id
    return
  }
  errorKey.value = ''
  try {
    await deleteRoutine(routine.id)
    confirmingId.value = ''
    await reload()
  } catch (error) {
    showError(error)
  }
}
</script>

<template>
  <main class="screen">
    <header class="page-head">
      <h1>{{ t('routines.title') }}</h1>
    </header>
    <h2 class="section-title">
      {{ t('routines.list') }}
    </h2>
    <p
      v-if="loading"
      class="banner"
      role="status"
    >
      {{ t('common.loading') }}
    </p>
    <p
      v-if="errorKey"
      class="banner banner-alert"
      role="alert"
    >
      {{ t(errorKey) }}
    </p>
    <p
      v-if="!loading && routines.length === 0"
      class="empty"
    >
      {{ t('common.empty') }}
    </p>
    <ul class="stack">
      <li
        v-for="routine in routines"
        :key="routine.id"
        class="card"
      >
        <div class="card-head">
          <div class="card-main">
            <strong>{{ routine.name }}</strong>
            <span
              class="chip"
              :data-level="routine.enabled ? 'ok' : 'off'"
              :title="routine.timezone"
            >{{ routine.enabled ? t('routines.on') : t('routines.off') }}</span>
          </div>
          <button
            class="btn btn-danger"
            type="button"
            @click="remove(routine)"
          >
            {{ confirmingId === routine.id ? t('common.confirmDelete') : t('common.delete') }}
          </button>
        </div>
      </li>
    </ul>
    <form
      class="panel"
      @submit.prevent="addRoutine"
    >
      <label class="field">
        <span>{{ t('common.name') }}</span>
        <input
          v-model="name"
          required
        >
      </label>
      <div
        class="time-row"
        role="group"
        :aria-label="t('routines.time')"
      >
        <label class="field">
          <span>{{ t('routines.hour') }}</span>
          <input
            v-model.number="hour"
            type="number"
            min="0"
            max="23"
            required
          >
        </label>
        <span
          class="time-sep"
          aria-hidden="true"
        >:</span>
        <label class="field">
          <span>{{ t('routines.minute') }}</span>
          <input
            v-model.number="minute"
            type="number"
            min="0"
            max="59"
            required
          >
        </label>
      </div>
      <fieldset class="days">
        <legend>{{ t('routines.days') }}</legend>
        <label
          v-for="day in weekdayNumbers"
          :key="day"
        >
          <input
            v-model="days"
            type="checkbox"
            :value="day"
          >
          {{ t(`routines.day${day}`) }}
        </label>
      </fieldset>
      <label class="field">
        <span>{{ t('routines.code') }}</span>
        <input
          v-model="codeId"
          required
        >
      </label>
      <button
        class="btn btn-primary"
        type="submit"
        :disabled="days.length === 0"
      >
        {{ t('common.add') }}
      </button>
    </form>
  </main>
</template>
