<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import {
  ApiError,
  createRoutine,
  deleteRoutine,
  listCodes,
  listDevices,
  listProfiles,
  listRemotes,
  listRoutines,
  replaceRoutine,
  setRoutineEnabled,
  type Code,
  type Device,
  type FollowProfile,
  type Remote,
  type Routine,
} from '../api'
import { readMidea, readMideaFollowMe } from '../midea'
import { useLiveRefresh } from '../live'
import RoutineActionRow from '../components/RoutineActionRow.vue'
import {
  WEEKDAYS,
  WEEKEND,
  WORKDAYS,
  buildPayload,
  buttonsOf,
  climateChoices,
  daysOf,
  describeAgo,
  describeDays,
  describeMoment,
  describeStep,
  describeTimes,
  draftFrom,
  emptyStep,
  emptyTime,
  outcomeKey,
  pad,
  profileChoices,
  remoteChoices,
  timeLabel,
  type Choice,
  type StepDraft,
  type TimeDraft,
} from '../routineForm'

const { t, te } = useI18n()
const loading = ref(true)
const saving = ref(false)
const errorKey = ref('')
const noticeKey = ref('')
const routines = ref<Routine[]>([])
const devices = ref<Device[]>([])
const remotes = ref<Remote[]>([])
const profiles = ref<FollowProfile[]>([])
const codesByRemote = ref<Record<string, Code[]>>({})
const confirmingId = ref('')
const editingId = ref('')
const composer = ref<HTMLElement | null>(null)
const pageTop = ref<HTMLElement | null>(null)

const name = ref('')
const times = ref<TimeDraft[]>([emptyTime()])
const nextTime = ref('19:00')
const days = ref<number[]>([...WORKDAYS])
const recover = ref(false)

const buttons = computed<Record<string, string[]>>(() => {
  const result: Record<string, string[]> = {}
  for (const [remoteId, codes] of Object.entries(codesByRemote.value)) {
    result[remoteId] = buttonsOf(codes)
  }
  return result
})

const mideaRemotes = computed(() => {
  const found = new Set<string>()
  for (const [remoteId, codes] of Object.entries(codesByRemote.value)) {
    if (codes.some((code) => readMidea(code.frame_hex) || readMideaFollowMe(code.frame_hex))) {
      found.add(remoteId)
    }
  }
  return found
})

const deviceNames = computed(() =>
  Object.fromEntries(devices.value.map((device) => [device.id, device.name])),
)
const remoteOptions = computed(() => remoteChoices(remotes.value))
const climateOptions = computed(() =>
  climateChoices(remotes.value, mideaRemotes.value, deviceNames.value),
)
const profileOptions = computed<Choice[]>(() => profileChoices(profiles.value, deviceNames.value))
const profileDevice = computed<Record<string, string>>(() =>
  Object.fromEntries(profiles.value.map((profile) => [profile.id, profile.device_id])),
)
const remoteDevice = computed<Record<string, string>>(() =>
  Object.fromEntries(remotes.value.map((remote) => [remote.id, remote.device_id])),
)
const remoteNames = computed<Record<string, string>>(() =>
  Object.fromEntries(remotes.value.map((remote) => [remote.id, remote.name])),
)
const profileNames = computed<Record<string, string>>(() =>
  Object.fromEntries(profiles.value.map((profile) => [profile.id, profile.name])),
)
const canAddClimate = computed(() => climateOptions.value.length > 0)
const editing = computed(() => editingId.value !== '')

/** Soonest first, switched-off routines last, so the list reads like a day. */
const ordered = computed(() =>
  [...routines.value].sort((left, right) => {
    if (left.enabled !== right.enabled) return left.enabled ? -1 : 1
    const leftAt = left.next_run_at ? new Date(left.next_run_at).getTime() : Number.MAX_SAFE_INTEGER
    const rightAt = right.next_run_at ? new Date(right.next_run_at).getTime() : Number.MAX_SAFE_INTEGER
    if (leftAt !== rightAt) return leftAt - rightAt
    return left.name.localeCompare(right.name, 'it')
  }),
)

const soonest = computed(() => ordered.value.find((routine) => routine.enabled) ?? null)

function showError(error: unknown) {
  noticeKey.value = ''
  if (error instanceof ApiError && te(error.translationKey)) errorKey.value = error.translationKey
  else errorKey.value = 'errors.generic'
}

async function loadCodes() {
  const loaded: Record<string, Code[]> = {}
  for (const remote of remotes.value) {
    try {
      loaded[remote.id] = await listCodes(remote.id)
    } catch {
      loaded[remote.id] = []
    }
  }
  codesByRemote.value = loaded
}

async function reload() {
  routines.value = await listRoutines()
}

onMounted(async () => {
  try {
    const [loadedDevices, loadedProfiles] = await Promise.all([listDevices(), listProfiles()])
    devices.value = loadedDevices
    profiles.value = loadedProfiles
    const perDevice = await Promise.all(loadedDevices.map((device) => listRemotes(device.id)))
    remotes.value = perDevice.flat()
    await loadCodes()
    await reload()
  } catch (error) {
    showError(error)
  } finally {
    loading.value = false
  }
})

useLiveRefresh(() => reload(), {
  when: () => confirmingId.value === '' && !saving.value,
})

function addTime(value = nextTime.value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value)
  if (!match) return
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (times.value.some((time) => time.hour === hour && time.minute === minute)) return
  times.value = sortTimes([...times.value, emptyTime(hour, minute)])
}

/** The earliest first, so "Inizio" and "Fine" always read top to bottom. */
function sortTimes(list: TimeDraft[]): TimeDraft[] {
  return [...list].sort(
    (left, right) => left.hour * 60 + left.minute - (right.hour * 60 + right.minute),
  )
}

/** Another copy of a time with the same actions: same on both ends is a common wish. */
function duplicateTime(index: number) {
  const time = times.value[index]
  if (time === undefined) return
  const total = (time.hour * 60 + time.minute + 60) % (24 * 60)
  const hour = Math.floor(total / 60)
  const minute = total % 60
  if (times.value.some((other) => other.hour === hour && other.minute === minute)) return
  times.value = sortTimes([
    ...times.value,
    { hour, minute, steps: time.steps.map((step) => ({ ...step })) },
  ])
}

function shiftTime(index: number, delta: number) {
  const time = times.value[index]
  if (time === undefined) return
  const total = (time.hour * 60 + time.minute + delta + 24 * 60) % (24 * 60)
  moveTimeTo(index, Math.floor(total / 60), total % 60)
}

/** The clock is the precise choice: any minute of the day, not only quarters. */
function setTimeFrom(index: number, event: Event) {
  const input = event.target as HTMLInputElement | null
  if (input === null) return
  const time = times.value[index]
  const match = /^(\d{1,2}):(\d{2})$/.exec(input.value)
  if (time === undefined || match === null) {
    // A half-typed clock is not a time: put back what the routine actually has.
    if (time !== undefined) input.value = formatTime(time.hour, time.minute)
    return
  }
  if (!moveTimeTo(index, Number(match[1]), Number(match[2]))) {
    input.value = formatTime(time.hour, time.minute)
  }
}

/** Moves a time's clock and keeps the actions; false when that time is already taken. */
function moveTimeTo(index: number, hour: number, minute: number): boolean {
  const taken = times.value.some(
    (other, position) => position !== index && other.hour === hour && other.minute === minute,
  )
  if (taken) return false
  // Moving a time keeps its actions: only the clock changes.
  times.value = sortTimes(
    times.value.map((other, position) => (position === index ? { ...other, hour, minute } : other)),
  )
  return true
}

/** A tap on the clock opens the native picker on a computer: there the segments only take typing. */
function openPicker(event: MouseEvent) {
  const input = event.currentTarget as HTMLInputElement | null
  if (input === null || typeof input.showPicker !== 'function') return
  // On a phone the tap already opens the picker; forcing it twice would close it again.
  if (typeof window.matchMedia === 'function' && !window.matchMedia('(pointer: fine)').matches) return
  try {
    input.showPicker()
  } catch {
    // Already open, or the browser wants its own moment: the clock still takes typing.
  }
}

function removeTime(index: number) {
  times.value = times.value.filter((_, position) => position !== index)
}

function addStepAt(index: number, kind: StepDraft['kind']) {
  const time = times.value[index]
  if (time === undefined) return
  times.value = times.value.map((other, position) =>
    position === index ? { ...other, steps: [...other.steps, emptyStep(kind)] } : other,
  )
}

function removeStepAt(index: number, row: number) {
  const time = times.value[index]
  if (time === undefined) return
  times.value = times.value.map((other, position) =>
    position === index
      ? { ...other, steps: other.steps.filter((_, at) => at !== row) }
      : other,
  )
}

function moveStepAt(index: number, row: number, delta: number) {
  const time = times.value[index]
  if (time === undefined) return
  const target = row + delta
  if (target < 0 || target >= time.steps.length) return
  const steps = [...time.steps]
  const moved = steps[row]!
  steps.splice(row, 1)
  steps.splice(target, 0, moved)
  times.value = times.value.map((other, position) =>
    position === index ? { ...other, steps } : other,
  )
}

function updateStepAt(index: number, row: number, patch: Partial<StepDraft>) {
  times.value = times.value.map((time, position) =>
    position === index
      ? {
          ...time,
          steps: time.steps.map((step, at) => (at === row ? { ...step, ...patch } : step)),
        }
      : time,
  )
}

function toggleDay(day: number) {
  days.value = days.value.includes(day)
    ? days.value.filter((item) => item !== day)
    : [...days.value, day].sort((left, right) => left - right)
}

function chooseDays(preset: readonly number[]) {
  days.value = [...preset]
}

/** One line per time of the day, so the card reads as a schedule and not a pile. */
function summary(routine: Routine): { time: string; actions: string[] }[] {
  const names = { remotes: remoteNames.value, profiles: profileNames.value }
  return [...routine.triggers]
    .sort((left, right) => left.hour * 60 + left.minute - (right.hour * 60 + right.minute))
    .map((trigger) => ({
      time: formatTime(trigger.hour, trigger.minute),
      actions: (trigger.steps ?? []).map((step) => describeStep(step, names)),
    }))
}

function resetComposer() {
  name.value = ''
  times.value = [emptyTime()]
  days.value = [...WORKDAYS]
  recover.value = false
  editingId.value = ''
}

async function focusComposer() {
  await nextTick()
  composer.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

/** Back to the top, where the confirmation and the routine just saved now are. */
async function focusPageTop() {
  await nextTick()
  pageTop.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

function startEdit(routine: Routine) {
  const draft = draftFrom(routine, mideaRemotes.value)
  name.value = draft.name
  times.value = draft.times
  days.value = draft.days
  recover.value = draft.recover
  editingId.value = routine.id
  errorKey.value = ''
  noticeKey.value = ''
  void focusComposer()
}

function cancelEdit() {
  resetComposer()
  errorKey.value = ''
  noticeKey.value = ''
}

async function save() {
  if (saving.value) return
  errorKey.value = ''
  noticeKey.value = ''
  const result = buildPayload({
    name: name.value,
    times: times.value,
    days: days.value,
    recover: recover.value,
    profileDevice: profileDevice.value,
    remoteDevice: remoteDevice.value,
    profiles: profiles.value.map((profile) => ({
      id: profile.id,
      deviceId: profile.device_id,
      remoteId: profile.remote_id ?? null,
      enabled: profile.enabled,
    })),
  })
  if ('problem' in result) {
    errorKey.value = `routines.${result.problem}`
    return
  }
  saving.value = true
  try {
    if (editingId.value) await replaceRoutine(editingId.value, result.payload)
    else await createRoutine(result.payload)
    noticeKey.value = editingId.value ? 'routines.updated' : 'routines.saved'
    resetComposer()
    await reload()
    // Back to the top: the confirmation and the saved routine are up there, not at the form.
    void focusPageTop()
  } catch (error) {
    showError(error)
  } finally {
    saving.value = false
  }
}

async function toggle(routine: Routine) {
  errorKey.value = ''
  try {
    await setRoutineEnabled(routine.id, !routine.enabled)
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
    if (editingId.value === routine.id) resetComposer()
    await reload()
  } catch (error) {
    showError(error)
  }
}

function formatTime(hour: number, minute: number): string {
  return `${pad(hour)}:${pad(minute)}`
}
</script>

<template>
  <main
    ref="pageTop"
    class="screen"
  >
    <header class="page-head">
      <p class="eyebrow">
        {{ t('app.eyebrow') }}
      </p>
      <h1>{{ t('routines.title') }}</h1>
      <p class="lead">
        {{ t('routines.lead') }}
      </p>
    </header>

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
      v-else-if="noticeKey"
      class="banner"
      role="status"
    >
      {{ t(noticeKey) }}
    </p>

    <section
      v-if="!loading && devices.length === 0"
      class="empty"
    >
      <strong>{{ t('routines.noDevices') }}</strong>
    </section>

    <template v-else-if="!loading">
      <section
        v-if="soonest"
        class="routines-next"
        data-testid="next-up"
      >
        <p class="eyebrow">
          {{ t('routines.nextUp') }}
        </p>
        <p class="routines-next-line">
          <strong>{{ describeMoment(soonest.next_run_at) }}</strong>
          <span>{{ soonest.name }}</span>
        </p>
      </section>

      <h2 class="section-title">
        {{ t('routines.list') }}
      </h2>
      <p
        v-if="routines.length === 0"
        class="empty"
      >
        {{ t('routines.empty') }}
      </p>
      <ul
        v-else
        class="stack"
      >
        <li
          v-for="routine in ordered"
          :key="routine.id"
          class="card routine-card"
          :class="{ 'is-off': !routine.enabled }"
          :data-testid="`routine-${routine.id}`"
        >
          <div class="routine-top">
            <div class="routine-when">
              <p class="routine-times">
                {{ describeTimes(routine) }}
              </p>
              <p class="routine-days">
                {{ describeDays(daysOf(routine)) }}
              </p>
            </div>
            <button
              class="switch"
              type="button"
              role="switch"
              :aria-checked="routine.enabled"
              :aria-label="`${t('routines.onOff')}: ${routine.name}`"
              @click="toggle(routine)"
            />
          </div>

          <p class="routine-name">
            {{ routine.name }}
          </p>

          <ul
            v-if="summary(routine).length"
            class="routine-actions routine-plan"
          >
            <li
              v-for="line in summary(routine)"
              :key="line.time"
            >
              <span class="routine-plan-time">{{ line.time }}</span>
              <span class="routine-plan-actions">{{ line.actions.join(' · ') || t('routines.timeNeedsAction') }}</span>
            </li>
          </ul>

          <p class="routine-when-next">
            <template v-if="routine.enabled">
              <template v-if="routine.next_run_at">
                {{ t('routines.firesIn', { when: describeMoment(routine.next_run_at) }) }}
              </template>
              <template v-else>
                {{ t('routines.noMoreToday') }}
              </template>
            </template>
            <template v-else>
              {{ t('routines.switchedOff') }}
            </template>
          </p>

          <div
            v-if="routine.recent_runs.length"
            class="run-history"
            :aria-label="t('routines.history')"
          >
            <span
              v-for="run in routine.recent_runs"
              :key="run.id"
              class="chip"
              :data-level="run.outcome === 'success' ? 'ok' : run.outcome === 'failed' ? 'error' : 'off'"
              :title="run.error_detail ?? describeAgo(run.started_at)"
            >{{ t(`routines.outcomes.${outcomeKey(run.outcome)}`) }} · {{ describeAgo(run.started_at) }}</span>
          </div>
          <p
            v-if="routine.recent_runs[0]?.error_detail"
            class="run-error"
          >
            {{ routine.recent_runs[0].error_detail }}
          </p>

          <div class="routine-tools">
            <button
              class="btn btn-ghost"
              type="button"
              @click="startEdit(routine)"
            >
              {{ t('common.change') }}
            </button>
            <button
              class="btn btn-ghost"
              type="button"
              @click="remove(routine)"
            >
              {{ confirmingId === routine.id ? t('common.confirmDelete') : t('common.delete') }}
            </button>
          </div>
        </li>
      </ul>

      <form
        ref="composer"
        class="panel composer"
        data-testid="composer"
        @submit.prevent="save"
      >
        <div class="composer-head">
          <h2>{{ editing ? t('routines.edit') : t('routines.new') }}</h2>
          <button
            v-if="editing"
            class="btn btn-ghost"
            type="button"
            @click="cancelEdit"
          >
            {{ t('common.cancel') }}
          </button>
        </div>

        <label class="field">
          <span>{{ t('common.name') }}</span>
          <input
            v-model="name"
            required
            :placeholder="t('routines.namePlaceholder')"
          >
        </label>

        <fieldset class="group">
          <legend>{{ t('routines.when') }}</legend>
          <p class="help">
            {{ t('routines.timeHint') }}
          </p>
          <ul class="stack time-blocks">
            <li
              v-for="(time, index) in times"
              :key="`block-${index}`"
              class="time-block"
              :data-testid="`time-block-${index}`"
            >
              <div class="time-block-head">
                <span
                  v-if="timeLabel(times, index)"
                  class="time-badge"
                  :data-testid="`time-badge-${index}`"
                >
                  {{ t(`routines.${timeLabel(times, index)}`) }}
                </span>
                <button
                  class="time-step"
                  type="button"
                  :aria-label="t('routines.timeEarlier')"
                  @click="shiftTime(index, -15)"
                >
                  −
                </button>
                <input
                  class="time-clock"
                  type="time"
                  :value="formatTime(time.hour, time.minute)"
                  :aria-label="t('routines.timeExact')"
                  :data-testid="`time-clock-${index}`"
                  @click="openPicker"
                  @change="setTimeFrom(index, $event)"
                >
                <button
                  class="time-step"
                  type="button"
                  :aria-label="t('routines.timeLater')"
                  @click="shiftTime(index, 15)"
                >
                  +
                </button>
                <button
                  class="time-copy"
                  type="button"
                  :aria-label="t('routines.duplicateTime')"
                  @click="duplicateTime(index)"
                >
                  {{ t('routines.duplicate') }}
                </button>
                <button
                  v-if="times.length > 1"
                  class="time-remove"
                  type="button"
                  :aria-label="t('routines.removeTime')"
                  @click="removeTime(index)"
                >
                  ×
                </button>
              </div>

              <ul class="stack action-list">
                <li
                  v-for="(step, row) in time.steps"
                  :key="row"
                >
                  <RoutineActionRow
                    :step="step"
                    :remotes="remoteOptions"
                    :buttons="buttons"
                    :climates="climateOptions"
                    :profiles="profileOptions"
                    :index="row"
                    :movable="time.steps.length > 1"
                    @update="(at, patch) => updateStepAt(index, at, patch)"
                    @remove="(at) => removeStepAt(index, at)"
                    @move="(at, delta) => moveStepAt(index, at, delta)"
                  />
                </li>
              </ul>

              <p
                v-if="time.steps.length === 0"
                class="help time-empty"
              >
                {{ t('routines.timeNeedsAction') }}
              </p>

              <div class="chips">
                <button
                  class="chip chip-button"
                  type="button"
                  @click="addStepAt(index, 'remote')"
                >
                  + {{ t('routines.kindRemote') }}
                </button>
                <button
                  class="chip chip-button"
                  type="button"
                  :disabled="!canAddClimate"
                  @click="addStepAt(index, 'climate')"
                >
                  + {{ t('routines.kindClimate') }}
                </button>
                <button
                  class="chip chip-button"
                  type="button"
                  :disabled="profileOptions.length === 0"
                  @click="addStepAt(index, 'follow')"
                >
                  + {{ t('routines.kindFollow') }}
                </button>
                <button
                  class="chip chip-button"
                  type="button"
                  @click="addStepAt(index, 'wait')"
                >
                  + {{ t('routines.kindWait') }}
                </button>
              </div>
            </li>
          </ul>
          <div class="time-row">
            <label class="field">
              <span>{{ t('routines.addTime') }}</span>
              <input
                v-model="nextTime"
                type="time"
              >
            </label>
            <button
              class="btn"
              type="button"
              @click="addTime()"
            >
              {{ t('common.add') }}
            </button>
          </div>
          <p
            v-if="!canAddClimate"
            class="help"
          >
            {{ t('routines.noClimate') }}
          </p>
        </fieldset>

        <fieldset class="group">
          <legend>{{ t('routines.days') }}</legend>
          <div class="day-grid">
            <button
              v-for="day in WEEKDAYS"
              :key="day"
              class="day-toggle"
              type="button"
              :aria-pressed="days.includes(day)"
              :class="{ 'is-on': days.includes(day) }"
              @click="toggleDay(day)"
            >
              {{ t(`routines.day${day}`) }}
            </button>
          </div>
          <div class="chips day-presets">
            <button
              class="chip chip-button"
              type="button"
              @click="chooseDays(WEEKDAYS)"
            >
              {{ t('routines.everyDay') }}
            </button>
            <button
              class="chip chip-button"
              type="button"
              @click="chooseDays(WORKDAYS)"
            >
              {{ t('routines.workdays') }}
            </button>
            <button
              class="chip chip-button"
              type="button"
              @click="chooseDays(WEEKEND)"
            >
              {{ t('routines.weekend') }}
            </button>
          </div>
        </fieldset>

        <fieldset class="group">
          <legend>{{ t('routines.recover') }}</legend>
          <label class="check-row">
            <input
              :checked="!recover"
              type="radio"
              name="recover"
              @change="recover = false"
            >
            <span>{{ t('routines.recoverSkip') }}</span>
          </label>
          <label class="check-row">
            <input
              :checked="recover"
              type="radio"
              name="recover"
              @change="recover = true"
            >
            <span>{{ t('routines.recoverWindow') }}</span>
          </label>
        </fieldset>

        <button
          class="btn btn-primary"
          type="submit"
          :disabled="saving"
        >
          {{ editing ? t('common.saveChanges') : t('routines.create') }}
        </button>
      </form>
    </template>
  </main>
</template>
