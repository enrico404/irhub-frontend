import type { Code, Remote, Routine, RoutineStep } from './api'

export type ActionKind = 'remote' | 'climate' | 'follow' | 'wait'

export interface Choice {
  id: string
  label: string
}

export interface StepDraft {
  kind: ActionKind
  remoteId: string
  /** Which command of the air conditioner: a temperature, or a learned button. */
  climateFunction: ClimateFunction
  name: string
  temperature: number
  /** Which way a relative step moves: +1 or -1 degree from where the AC is now. */
  deltaC: 1 | -1
  thenFollow: boolean
  profileId: string
  followOn: boolean
  seconds: number
}

/** `temperature` writes the degrees into the Midea frame; `button` sends a learned key. */
export type ClimateFunction = 'temperature' | 'step' | 'button'

export interface TimeDraft {
  hour: number
  minute: number
  steps: StepDraft[]
}

/** A time with the actions it sends; the beginning and the end differ. */
export function emptyTime(hour = 7, minute = 0): TimeDraft {
  return { hour, minute, steps: [emptyStep()] }
}

/** The order used everywhere: Monday first, as the backend stores weekdays. */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const
export const WORKDAYS = [0, 1, 2, 3, 4]
export const WEEKEND = [5, 6]
export const MIN_TEMP = 17
export const MAX_TEMP = 30

export function emptyStep(kind: ActionKind = 'remote'): StepDraft {
  return {
    kind,
    remoteId: '',
    climateFunction: 'temperature',
    name: '',
    temperature: 22,
    deltaC: 1,
    thenFollow: false,
    profileId: '',
    followOn: true,
    seconds: 30,
  }
}

/** The buttons a remote actually has, newest spelling of each name. */
export function buttonsOf(codes: Code[]): string[] {
  const names: string[] = []
  for (const code of codes) {
    const name = code.name.trim()
    if (name && !names.includes(name)) names.push(name)
  }
  return names
}

export interface ProfileLink {
  id: string
  deviceId: string
  remoteId?: string | null
  enabled?: boolean
}

/** Remotes whose codes include a Midea command, so a temperature can be written into it. */
export function climateChoices(
  remotes: Remote[],
  mideaRemotes: Set<string>,
  deviceNames: Record<string, string> = {},
): Choice[] {
  return remotes
    .filter((remote) => mideaRemotes.has(remote.id))
    .map((remote) => {
      const device = deviceNames[remote.device_id]
      const label = device ? `${remote.name} · ${device}` : remote.name
      return { id: remote.id, label }
    })
}

export function remoteChoices(remotes: Remote[]): Choice[] {
  return remotes.map((remote) => ({ id: remote.id, label: remote.name }))
}

export function profileChoices(
  profiles: { id: string; name: string; device_id: string }[],
  deviceNames: Record<string, string>,
): Choice[] {
  return profiles.map((profile) => {
    const device = deviceNames[profile.device_id] ?? ''
    return { id: profile.id, label: device ? `${profile.name} · ${device}` : profile.name }
  })
}

export interface Payload {
  name: string
  triggers: {
    weekdays: number[]
    hour: number
    minute: number
    steps: { type: string; params: Record<string, unknown> }[]
  }[]
  recoverWithinMinutes: number | null
}

export type Problem =
  | 'needName'
  | 'needTime'
  | 'needDay'
  | 'needAction'
  | 'needRemote'
  | 'needClimate'
  | 'needClimateButton'
  | 'needFollow'

/** The actions of one time, as the request carries them. */
type WireStep = { type: string; params: Record<string, unknown> }

/**
 * Build the request body. Returns the first problem a person can fix, so the screen can
 * say what is missing instead of saving a time that does nothing at seven.
 */
export function buildPayload(input: {
  name: string
  times: TimeDraft[]
  days: number[]
  recover: boolean
  profileDevice: Record<string, string>
  remoteDevice: Record<string, string>
  profiles?: ProfileLink[]
}): { payload: Payload } | { problem: Problem } {
  const name = input.name.trim()
  if (!name) return { problem: 'needName' }
  const times = input.times.filter(
    (time) => Number.isFinite(time.hour) && Number.isFinite(time.minute),
  )
  if (times.length === 0) return { problem: 'needTime' }
  if (input.days.length === 0) return { problem: 'needDay' }
  // Every time carries its own actions: one left empty is a mistake to fix now.
  if (times.some((time) => time.steps.length === 0)) return { problem: 'needAction' }

  const triggers: Payload['triggers'] = []
  for (const time of times) {
    const actions = actionsOf(
      time.steps,
      input.profileDevice,
      input.remoteDevice,
      input.profiles ?? [],
    )
    if ('problem' in actions) return actions
    triggers.push({
      weekdays: [...input.days].sort((left, right) => left - right),
      hour: Number(time.hour),
      minute: Number(time.minute),
      steps: actions.steps,
    })
  }

  return {
    payload: {
      name,
      triggers,
      recoverWithinMinutes: input.recover ? 15 : null,
    },
  }
}

/** Turns the rows of one time into the steps the backend runs, in order. */
function actionsOf(
  rows: StepDraft[],
  profileDevice: Record<string, string>,
  remoteDevice: Record<string, string>,
  profiles: ProfileLink[] = [],
): { steps: WireStep[] } | { problem: Problem } {
  const steps: WireStep[] = []
  for (const step of rows) {
    if (step.kind === 'remote') {
      if (!step.remoteId || !step.name.trim()) return { problem: 'needRemote' }
      steps.push({
        type: 'send_code_name',
        params: { remote_id: step.remoteId, name: step.name.trim() },
      })
      continue
    }
    if (step.kind === 'climate') {
      if (!step.remoteId) return { problem: 'needClimate' }
      if (step.climateFunction === 'button') {
        // A learned key of the air conditioner: off, fan, swing, whatever was learned.
        if (!step.name.trim()) return { problem: 'needClimateButton' }
        steps.push({
          type: 'send_code_name',
          params: { remote_id: step.remoteId, name: step.name.trim() },
        })
        continue
      }
      if (step.climateFunction === 'step') {
        // "One degree up" is relative: the backend reads the target from the remote,
        // so the learned button's own temperature never leaks into the routine.
        steps.push({
          type: 'climate_step',
          params: { remote_id: step.remoteId, delta_c: step.deltaC },
        })
        continue
      }
      const temperature = Math.min(MAX_TEMP, Math.max(MIN_TEMP, Math.round(step.temperature)))
      steps.push({
        type: 'climate_temp',
        params: { remote_id: step.remoteId, temperature_c: temperature },
      })
      if (step.thenFollow) {
        const profile = profileForDevice(step.remoteId, remoteDevice, profileDevice, profiles)
        if (!profile) return { problem: 'needFollow' }
        steps.push({ type: 'follow_me_enable', params: { profile_id: profile } })
      }
      continue
    }
    if (step.kind === 'follow') {
      if (!step.profileId) return { problem: 'needFollow' }
      steps.push({
        type: step.followOn ? 'follow_me_enable' : 'follow_me_disable',
        params: { profile_id: step.profileId },
      })
      continue
    }
    steps.push({ type: 'wait', params: { seconds: Math.max(1, Math.round(step.seconds)) } })
  }

  return { steps }
}

/** The enabled profile linked to this conditioner, or the only one on its Broadlink. */
export function profileForDevice(
  remoteId: string,
  remoteDevice: Record<string, string>,
  profileDevice: Record<string, string>,
  profiles: ProfileLink[] = [],
): string | null {
  const device = remoteDevice[remoteId]
  if (!device) return null
  const onDevice = profiles.filter((profile) => profile.deviceId === device)
  const onRemote = onDevice.filter((profile) => profile.remoteId === remoteId)
  const pool = onRemote.length > 0 ? onRemote : onDevice
  if (pool.length > 0) return pool.find((profile) => profile.enabled)?.id ?? pool[0]?.id ?? null
  const found = Object.entries(profileDevice).find(([, profileDeviceId]) => profileDeviceId === device)
  return found ? found[0] : null
}

/** A sentence a person reads back before saving. */
export function describeStep(
  step: RoutineStep,
  names: { remotes: Record<string, string>; profiles: Record<string, string> },
): string {
  if (step.type === 'send_code_name') {
    const remote = names.remotes[String(step.params['remote_id'])] ?? '?'
    return `${remote}: ${String(step.params['name'])}`
  }
  if (step.type === 'climate_temp') {
    const remote = names.remotes[String(step.params['remote_id'])] ?? '?'
    return `${remote} a ${String(step.params['temperature_c'])}°`
  }
  if (step.type === 'climate_step') {
    const remote = names.remotes[String(step.params['remote_id'])] ?? '?'
    const delta = Number(step.params['delta_c']) < 0 ? '−1°' : '+1°'
    return `${remote} ${delta}`
  }
  if (step.type === 'follow_me_enable') {
    return `Segui attivo: ${names.profiles[String(step.params['profile_id'])] ?? '?'}`
  }
  if (step.type === 'follow_me_disable') {
    return `Segui spento: ${names.profiles[String(step.params['profile_id'])] ?? '?'}`
  }
  if (step.type === 'wait') {
    const seconds = Number(step.params['seconds'])
    if (seconds >= 60 && seconds % 60 === 0) {
      const minutes = seconds / 60
      return `Attendi ${minutes} ${minutes === 1 ? 'minuto' : 'minuti'}`
    }
    return `Attendi ${seconds} ${seconds === 1 ? 'secondo' : 'secondi'}`
  }
  return String(step.type)
}

/** Fills the composer back from a saved routine, so it can be changed instead of retyped. */
export function draftFrom(
  routine: Routine,
  climateRemotes: Set<string> = new Set(),
): {
  name: string
  times: TimeDraft[]
  days: number[]
  recover: boolean
} {
  const days = daysOf(routine)
  const times = routine.triggers
    .map((trigger) => ({
      hour: trigger.hour,
      minute: trigger.minute,
      steps: stepsFrom(trigger.steps ?? [], climateRemotes),
    }))
    .sort((left, right) => left.hour * 60 + left.minute - (right.hour * 60 + right.minute))
  return {
    name: routine.name,
    times: times.length > 0 ? times : [emptyTime()],
    days,
    recover: routine.recover_within_minutes !== null && routine.recover_within_minutes !== undefined,
  }
}

/** The actions of one time, read back into the rows the composer shows. */
export function stepsFrom(saved: RoutineStep[], climateRemotes: Set<string> = new Set()): StepDraft[] {
  const drafts: StepDraft[] = []
  for (const step of saved) {
    const params = step.params
    if (step.type === 'send_code_name') {
      const remoteId = String(params['remote_id'] ?? '')
      const name = String(params['name'] ?? '')
      const draft = emptyStep('remote')
      draft.remoteId = remoteId
      draft.name = name
      // A key of an air conditioner goes back into the climate row it came from,
      // or editing the routine would move it to another kind of action.
      if (climateRemotes.has(remoteId)) {
        draft.kind = 'climate'
        draft.climateFunction = 'button'
      }
      drafts.push(draft)
      continue
    }
    if (step.type === 'climate_temp') {
      const draft = emptyStep('climate')
      draft.climateFunction = 'temperature'
      draft.remoteId = String(params['remote_id'] ?? '')
      draft.temperature = Number(params['temperature_c'] ?? 22)
      drafts.push(draft)
      continue
    }
    if (step.type === 'climate_step') {
      const draft = emptyStep('climate')
      draft.climateFunction = 'step'
      draft.remoteId = String(params['remote_id'] ?? '')
      draft.deltaC = Number(params['delta_c'] ?? 1) < 0 ? -1 : 1
      drafts.push(draft)
      continue
    }
    if (step.type === 'follow_me_enable') {
      const profileId = String(params['profile_id'] ?? '')
      const previous = drafts[drafts.length - 1]
      // The composer writes "climate then Follow Me" as one row: fold it back in.
      if (previous !== undefined && previous.kind === 'climate' && !previous.thenFollow) {
        previous.thenFollow = true
        continue
      }
      const draft = emptyStep('follow')
      draft.profileId = profileId
      draft.followOn = true
      drafts.push(draft)
      continue
    }
    if (step.type === 'follow_me_disable') {
      const draft = emptyStep('follow')
      draft.profileId = String(params['profile_id'] ?? '')
      draft.followOn = false
      drafts.push(draft)
      continue
    }
    if (step.type === 'wait') {
      const draft = emptyStep('wait')
      draft.seconds = Number(params['seconds'] ?? 30)
      drafts.push(draft)
      continue
    }
    // send_code carried a raw id the composer cannot show: skip it rather than lie.
  }
  return drafts.length > 0 ? drafts : [emptyStep()]
}

/** The union of the weekdays of a routine. */
export function daysOf(routine: Routine): number[] {
  const found = new Set<number>()
  for (const trigger of routine.triggers) {
    for (const day of trigger.weekdays) found.add(day)
  }
  return [...found].sort((left, right) => left - right)
}

const OUTCOME_LABEL: Record<string, string> = {
  success: 'ok',
  skipped: 'skipped',
  failed: 'failed',
}

/** A short Italian label for a run outcome. */
export function outcomeKey(outcome: string): string {
  return OUTCOME_LABEL[outcome] ?? 'failed'
}

/** "oggi 19:00", "domani 07:00", "gio 07:00": short enough for a badge. */
export function describeMoment(iso: string | null, now = new Date()): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const days = Math.round(
    (startOfDay(date).getTime() - startOfDay(now).getTime()) / 86_400_000,
  )
  if (days === 0) return `oggi ${time}`
  if (days === 1) return `domani ${time}`
  if (days === -1) return `ieri ${time}`
  const labels = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab']
  const label = labels[date.getDay()] ?? ''
  if (days > 1 && days < 7) return `${label} ${time}`
  return `${label} ${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${time}`
}

/** "2 minuti fa", "3 ore fa", "ieri". */
export function describeAgo(iso: string, now = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const seconds = Math.max(0, Math.round((now.getTime() - date.getTime()) / 1000))
  if (seconds < 60) return 'adesso'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min fa`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} ${hours === 1 ? 'ora' : 'ore'} fa`
  const days = Math.round(hours / 24)
  if (days === 1) return 'ieri'
  if (days < 7) return `${days} giorni fa`
  return describeMoment(iso, now)
}

function startOfDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate())
}

export function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function describeDays(days: number[]): string {
  const sorted = [...days].sort((left, right) => left - right)
  if (sorted.length === 7) return 'Tutti i giorni'
  if (sorted.join() === WORKDAYS.join()) return 'Feriali'
  if (sorted.join() === WEEKEND.join()) return 'Weekend'
  const labels = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
  return sorted.map((day) => labels[day] ?? '').join(' ')
}

export function describeTimes(routine: Routine): string {
  return routine.triggers
    .map((trigger) => `${pad(trigger.hour)}:${pad(trigger.minute)}`)
    .join(' · ')
}

/**
 * "start" on the earliest time of the day, "end" on the latest, "" in between.
 * A single time is just a time: calling it both would be a lie.
 */
export function timeLabel(times: { hour: number; minute: number }[], index: number): string {
  if (times.length < 2) return ''
  const minutes = times.map((time) => time.hour * 60 + time.minute)
  const value = minutes[index]
  if (value === undefined) return ''
  const lowest = Math.min(...minutes)
  const highest = Math.max(...minutes)
  if (lowest === highest) return ''
  if (value === lowest) return 'start'
  if (value === highest) return 'end'
  return ''
}
