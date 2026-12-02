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

function toggleDay(day: number) {
  days.value = days.value.includes(day) ? days.value.filter((item) => item !== day) : [...days.value, day]
}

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
  errorKey.value = ''
  try {
    await deleteRoutine(routine.id)
    await reload()
  } catch (error) {
    showError(error)
  }
}
</script>

<template>
  <main class="screen">
    <h1>{{ t('routines.title') }}</h1>
    <p
      v-if="loading"
      role="status"
    >
      {{ t('common.loading') }}
    </p>
    <p
      v-if="errorKey"
      role="alert"
    >
      {{ t(errorKey) }}
    </p>
    <p v-if="!loading && routines.length === 0">
      {{ t('common.empty') }}
    </p>
    <ul>
      <li
        v-for="routine in routines"
        :key="routine.id"
      >
        <span>{{ routine.name }}</span>
        <button
          type="button"
          @click="remove(routine)"
        >
          {{ t('common.delete') }}
        </button>
      </li>
    </ul>
    <form @submit.prevent="addRoutine">
      <label>
        {{ t('common.name') }}
        <input
          v-model="name"
          required
        >
      </label>
      <label>
        {{ t('routines.hour') }}
        <input
          v-model.number="hour"
          type="number"
          min="0"
          max="23"
          required
        >
      </label>
      <label>
        {{ t('routines.minute') }}
        <input
          v-model.number="minute"
          type="number"
          min="0"
          max="59"
          required
        >
      </label>
      <fieldset>
        <legend>{{ t('routines.days') }}</legend>
        <label
          v-for="day in weekdayNumbers"
          :key="day"
        >
          <input
            type="checkbox"
            :checked="days.includes(day)"
            @change="toggleDay(day)"
          >
          {{ t(`routines.day${day}`) }}
        </label>
      </fieldset>
      <label>
        {{ t('routines.code') }}
        <input
          v-model="codeId"
          required
        >
      </label>
      <button
        type="submit"
        :disabled="days.length === 0"
      >
        {{ t('common.add') }}
      </button>
    </form>
  </main>
</template>
