import { describe, expect, it } from 'vitest'

import type { Routine, RoutineStep } from './api'
import {
  buildPayload,
  buttonsOf,
  climateChoices,
  describeAgo,
  describeDays,
  describeMoment,
  describeStep,
  describeTimes,
  draftFrom,
  emptyStep,
  emptyTime,
  outcomeKey,
  profileChoices,
  stepsFrom,
  timeLabel,
} from './routineForm'

const names = {
  remotes: { rem: 'Condizionatore' },
  profiles: { prof: 'Segui Sala' },
}

describe('routineForm', () => {
  it('lists each learned button once, without empty names', () => {
    expect(
      buttonsOf([
        { id: '1', remote_id: 'rem', name: 'power', frame_hex: 'aa' },
        { id: '2', remote_id: 'rem', name: 'power', frame_hex: 'bb' },
        { id: '3', remote_id: 'rem', name: '  ', frame_hex: 'cc' },
        { id: '4', remote_id: 'rem', name: 'off', frame_hex: 'dd' },
      ]),
    ).toEqual(['power', 'off'])
  })

  it('offers only the remotes that can take a temperature', () => {
    const remotes = [
      { id: 'rem', device_id: 'dev', name: 'Condizionatore', icon: 'climate' },
      { id: 'tv', device_id: 'dev', name: 'TV', icon: 'remote' },
    ]

    expect(climateChoices(remotes, new Set(['rem']))).toEqual([
      { id: 'rem', label: 'Condizionatore' },
    ])
  })

  it('names the Broadlink too, so sala and camera are not the same row', () => {
    const remotes = [
      { id: 'sala', device_id: 'sala-dev', name: 'Condizionatore Sala', icon: 'climate' },
      { id: 'camera', device_id: 'camera-dev', name: 'Condizionatore Camera', icon: 'climate' },
    ]

    expect(
      climateChoices(remotes, new Set(['sala', 'camera']), {
        'sala-dev': 'Remote Sala',
        'camera-dev': 'Remote Camera',
      }),
    ).toEqual([
      { id: 'sala', label: 'Condizionatore Sala · Remote Sala' },
      { id: 'camera', label: 'Condizionatore Camera · Remote Camera' },
    ])
  })

  it('follows the enabled profile of this conditioner when two share a Broadlink', () => {
    const step = { ...emptyStep('climate'), remoteId: 'sala', temperature: 20, thenFollow: true }
    const result = buildPayload({
      name: 'Sala',
      times: [{ hour: 7, minute: 30, steps: [step] }],
      days: [5, 6],
      recover: false,
      profileDevice: { stale: 'sala-dev', live: 'sala-dev', camera: 'camera-dev' },
      remoteDevice: { sala: 'sala-dev', camera: 'camera-dev' },
      profiles: [
        { id: 'stale', deviceId: 'sala-dev', remoteId: 'sala', enabled: false },
        { id: 'camera', deviceId: 'camera-dev', remoteId: 'camera', enabled: true },
        { id: 'live', deviceId: 'sala-dev', remoteId: 'sala', enabled: true },
      ],
    })

    expect(result).toMatchObject({
      payload: {
        triggers: [
          {
            weekdays: [5, 6],
            steps: [
              { type: 'climate_temp', params: { remote_id: 'sala', temperature_c: 20 } },
              { type: 'follow_me_enable', params: { profile_id: 'live' } },
            ],
          },
        ],
      },
    })
  })

  it('labels a profile with its device so two names never look the same', () => {
    expect(
      profileChoices(
        [{ id: 'prof', name: 'Segui', device_id: 'dev' }],
        { dev: 'Soggiorno' },
      ),
    ).toEqual([{ id: 'prof', label: 'Segui · Soggiorno' }])
  })

  it('gives each time its own actions, so the beginning and the end differ', () => {
    const result = buildPayload({
      name: '  Giornata  ',
      times: [
        {
          hour: 7,
          minute: 0,
          steps: [
            { ...emptyStep('climate'), remoteId: 'rem', temperature: 22, thenFollow: true },
            { ...emptyStep('wait'), seconds: 5 },
          ],
        },
        {
          hour: 19,
          minute: 30,
          steps: [{ ...emptyStep('remote'), remoteId: 'rem', name: 'off' }],
        },
      ],
      days: [4, 0],
      recover: true,
      profileDevice: { prof: 'dev' },
      remoteDevice: { rem: 'dev' },
    })

    expect(result).toEqual({
      payload: {
        name: 'Giornata',
        triggers: [
          {
            weekdays: [0, 4],
            hour: 7,
            minute: 0,
            steps: [
              { type: 'climate_temp', params: { remote_id: 'rem', temperature_c: 22 } },
              { type: 'follow_me_enable', params: { profile_id: 'prof' } },
              { type: 'wait', params: { seconds: 5 } },
            ],
          },
          {
            weekdays: [0, 4],
            hour: 19,
            minute: 30,
            steps: [{ type: 'send_code_name', params: { remote_id: 'rem', name: 'off' } }],
          },
        ],
        recoverWithinMinutes: 15,
      },
    })
  })

  it('keeps the degrees inside the range the air conditioner understands', () => {
    const result = buildPayload({
      name: 'Caldo',
      times: [
        { hour: 6, minute: 15, steps: [{ ...emptyStep('climate'), remoteId: 'rem', temperature: 40 }] },
      ],
      days: [0],
      recover: false,
      profileDevice: {},
      remoteDevice: {},
    })

    expect(result).toMatchObject({
      payload: {
        triggers: [
          { steps: [{ type: 'climate_temp', params: { temperature_c: 30 } }] },
        ],
      },
    })
  })

  it('says what is missing instead of saving a routine that does nothing', () => {
    const base = {
      name: 'Prova',
      times: [{ hour: 7, minute: 0, steps: [emptyStep('remote')] }],
      days: [0],
      recover: false,
      profileDevice: {},
      remoteDevice: {},
    }

    expect(buildPayload({ ...base, name: ' ' })).toEqual({ problem: 'needName' })
    expect(buildPayload({ ...base, times: [] })).toEqual({ problem: 'needTime' })
    expect(buildPayload({ ...base, days: [] })).toEqual({ problem: 'needDay' })
    expect(
      buildPayload({ ...base, times: [{ hour: 7, minute: 0, steps: [] }] }),
    ).toEqual({ problem: 'needAction' })
    expect(buildPayload(base)).toEqual({ problem: 'needRemote' })
    expect(
      buildPayload({
        ...base,
        times: [{ hour: 7, minute: 0, steps: [emptyStep('climate')] }],
      }),
    ).toEqual({ problem: 'needClimate' })
    expect(
      buildPayload({
        ...base,
        times: [{ hour: 7, minute: 0, steps: [emptyStep('follow')] }],
      }),
    ).toEqual({ problem: 'needFollow' })
  })

  it('sends a learned key of the air conditioner when the function is a button', () => {
    const result = buildPayload({
      name: 'Sera',
      times: [
        {
          hour: 19,
          minute: 0,
          steps: [
            {
              ...emptyStep('climate'),
              remoteId: 'rem',
              climateFunction: 'button',
              name: 'off',
            },
          ],
        },
      ],
      days: [0],
      recover: false,
      profileDevice: {},
      remoteDevice: { rem: 'dev' },
    })

    expect(result).toEqual({
      payload: {
        name: 'Sera',
        triggers: [
          {
            weekdays: [0],
            hour: 19,
            minute: 0,
            steps: [{ type: 'send_code_name', params: { remote_id: 'rem', name: 'off' } }],
          },
        ],
        recoverWithinMinutes: null,
      },
    })
  })

  it('sends a relative degree step so the learned button temperature is never reused', () => {
    const result = buildPayload({
      name: 'Sera',
      times: [
        {
          hour: 19,
          minute: 0,
          steps: [
            { ...emptyStep('climate'), remoteId: 'rem', climateFunction: 'step', deltaC: 1 },
          ],
        },
      ],
      days: [0],
      recover: false,
      profileDevice: {},
      remoteDevice: { rem: 'dev' },
    })

    expect(result).toEqual({
      payload: {
        name: 'Sera',
        triggers: [
          {
            weekdays: [0],
            hour: 19,
            minute: 0,
            steps: [{ type: 'climate_step', params: { remote_id: 'rem', delta_c: 1 } }],
          },
        ],
        recoverWithinMinutes: null,
      },
    })
  })

  it('reads a saved degree step back as a step, not as a fixed temperature', () => {
    const [draft] = stepsFrom([
      { type: 'climate_step', params: { remote_id: 'rem', delta_c: -1 } },
    ])

    expect(draft).toMatchObject({ kind: 'climate', climateFunction: 'step', deltaC: -1 })
  })

  it('does not attach Follow Me to a key press', () => {
    const result = buildPayload({
      name: 'Sera',
      times: [
        {
          hour: 19,
          minute: 0,
          steps: [
            {
              ...emptyStep('climate'),
              remoteId: 'rem',
              climateFunction: 'button',
              name: 'off',
              thenFollow: true,
            },
          ],
        },
      ],
      days: [0],
      recover: false,
      profileDevice: { prof: 'dev' },
      remoteDevice: { rem: 'dev' },
    })

    expect(result).toMatchObject({
      payload: { triggers: [{ steps: [{ type: 'send_code_name' }] }] },
    })
  })

  it('asks for the key when the climate function is a button left empty', () => {
    const result = buildPayload({
      name: 'Sera',
      times: [
        {
          hour: 19,
          minute: 0,
          steps: [{ ...emptyStep('climate'), remoteId: 'rem', climateFunction: 'button' }],
        },
      ],
      days: [0],
      recover: false,
      profileDevice: {},
      remoteDevice: {},
    })

    expect(result).toEqual({ problem: 'needClimateButton' })
  })

  it('reads a saved button of the air conditioner back into the climate row', () => {
    const saved: Routine = {
      id: 'r',
      name: 'Sera',
      enabled: true,
      timezone: 'Europe/Rome',
      triggers: [
        {
          weekdays: [0],
          hour: 19,
          minute: 0,
          steps: [{ type: 'send_code_name', params: { remote_id: 'rem', name: 'off' } }],
        },
      ],
      next_run_at: null,
      recent_runs: [],
    }

    // Without knowing the remote is a climate one, the key stays a plain remote key.
    expect(draftFrom(saved).times[0]!.steps[0]).toMatchObject({ kind: 'remote', name: 'off' })

    const climate = draftFrom(saved, new Set(['rem'])).times[0]!.steps[0]!
    expect(climate).toMatchObject({ kind: 'climate', climateFunction: 'button', name: 'off' })
  })

  it('reads a saved temperature back with the degrees function, not the button one', () => {
    const saved: Routine = {
      id: 'r',
      name: 'Mattina',
      enabled: true,
      timezone: 'Europe/Rome',
      triggers: [
        {
          weekdays: [0],
          hour: 7,
          minute: 0,
          steps: [{ type: 'climate_temp', params: { remote_id: 'rem', temperature_c: 26 } }],
        },
      ],
      next_run_at: null,
      recent_runs: [],
    }

    expect(draftFrom(saved, new Set(['rem'])).times[0]!.steps[0]).toMatchObject({
      kind: 'climate',
      climateFunction: 'temperature',
      temperature: 26,
    })
  })

  it('refuses a time left without actions even when another one has them', () => {
    const result = buildPayload({
      name: 'Giornata',
      times: [
        { hour: 7, minute: 0, steps: [{ ...emptyStep('remote'), remoteId: 'rem', name: 'power' }] },
        { hour: 19, minute: 0, steps: [] },
      ],
      days: [0],
      recover: false,
      profileDevice: {},
      remoteDevice: {},
    })

    expect(result).toEqual({ problem: 'needAction' })
  })

  it('reads a saved routine back in plain words', () => {
    const step = (type: string, params: Record<string, unknown>): RoutineStep => ({ type, params })

    expect(describeStep(step('climate_temp', { remote_id: 'rem', temperature_c: 22 }), names)).toBe(
      'Condizionatore a 22°',
    )
    expect(describeStep(step('send_code_name', { remote_id: 'rem', name: 'power' }), names)).toBe(
      'Condizionatore: power',
    )
    expect(describeStep(step('follow_me_enable', { profile_id: 'prof' }), names)).toBe(
      'Segui attivo: Segui Sala',
    )
    expect(describeStep(step('follow_me_disable', { profile_id: 'prof' }), names)).toBe(
      'Segui spento: Segui Sala',
    )
    expect(describeStep(step('wait', { seconds: 5 }), names)).toBe('Attendi 5 secondi')
    expect(describeStep(step('wait', { seconds: 1 }), names)).toBe('Attendi 1 secondo')
    expect(describeStep(step('wait', { seconds: 120 }), names)).toBe('Attendi 2 minuti')
  })

  it('summarises the days and the times of a saved routine', () => {
    expect(describeDays([0, 1, 2, 3, 4, 5, 6])).toBe('Tutti i giorni')
    expect(describeDays([0, 1, 2, 3, 4])).toBe('Feriali')
    expect(describeDays([5, 6])).toBe('Weekend')
    expect(describeDays([2, 0])).toBe('Lun Mer')
    expect(
      describeTimes({
        id: 'r',
        name: 'Mattina',
        enabled: true,
        timezone: 'Europe/Rome',
        triggers: [
          { weekdays: [0], hour: 7, minute: 5, steps: [] },
          { weekdays: [0], hour: 19, minute: 0, steps: [] },
        ],
        next_run_at: null,
        recent_runs: [],
      }),
    ).toBe('07:05 · 19:00')
  })

  it('calls the earliest time Inizio and the latest Fine, and nothing in between', () => {
    const times = [
      { hour: 7, minute: 0 },
      { hour: 13, minute: 0 },
      { hour: 19, minute: 0 },
    ]

    expect(timeLabel(times, 0)).toBe('start')
    expect(timeLabel(times, 1)).toBe('')
    expect(timeLabel(times, 2)).toBe('end')
    // A single time is just a time: calling it both would be a lie.
    expect(timeLabel([{ hour: 7, minute: 0 }], 0)).toBe('')
    // Two times on the same minute cannot be told apart.
    expect(
      timeLabel(
        [
          { hour: 7, minute: 0 },
          { hour: 7, minute: 0 },
        ],
        0,
      ),
    ).toBe('')
  })

  it('reads a saved routine back into the composer, one block per time', () => {
    const saved: Routine = {
      id: 'r',
      name: 'Giornata',
      enabled: true,
      timezone: 'Europe/Rome',
      recover_within_minutes: 15,
      triggers: [
        {
          weekdays: [0, 1, 2, 3, 4],
          hour: 19,
          minute: 0,
          steps: [{ type: 'send_code_name', params: { remote_id: 'rem', name: 'off' } }],
        },
        {
          weekdays: [0, 1, 2, 3, 4],
          hour: 7,
          minute: 0,
          steps: [
            { type: 'climate_temp', params: { remote_id: 'rem', temperature_c: 24 } },
            { type: 'follow_me_enable', params: { profile_id: 'prof' } },
            { type: 'wait', params: { seconds: 45 } },
          ],
        },
      ],
      next_run_at: null,
      recent_runs: [],
    }

    const draft = draftFrom(saved)

    expect(draft.name).toBe('Giornata')
    // Sorted by the clock, and each time keeps its own actions.
    expect(draft.times.map((time) => `${time.hour}:${time.minute}`)).toEqual(['7:0', '19:0'])
    expect(draft.days).toEqual([0, 1, 2, 3, 4])
    expect(draft.recover).toBe(true)

    const morning = draft.times[0]!
    expect(morning.steps).toHaveLength(2)
    expect(morning.steps[0]).toMatchObject({
      kind: 'climate',
      remoteId: 'rem',
      temperature: 24,
      thenFollow: true,
    })
    expect(morning.steps[1]).toMatchObject({ kind: 'wait', seconds: 45 })

    const evening = draft.times[1]!
    expect(evening.steps).toHaveLength(1)
    expect(evening.steps[0]).toMatchObject({ kind: 'remote', remoteId: 'rem', name: 'off' })

    // Round trip: the draft rebuilds the same request body.
    const rebuilt = buildPayload({
      name: draft.name,
      times: draft.times,
      days: draft.days,
      recover: draft.recover,
      profileDevice: { prof: 'dev' },
      remoteDevice: { rem: 'dev' },
    })
    expect('payload' in rebuilt).toBe(true)
    if ('payload' in rebuilt) {
      expect(rebuilt.payload.triggers).toEqual([
        {
          weekdays: [0, 1, 2, 3, 4],
          hour: 7,
          minute: 0,
          steps: [
            { type: 'climate_temp', params: { remote_id: 'rem', temperature_c: 24 } },
            { type: 'follow_me_enable', params: { profile_id: 'prof' } },
            { type: 'wait', params: { seconds: 45 } },
          ],
        },
        {
          weekdays: [0, 1, 2, 3, 4],
          hour: 19,
          minute: 0,
          steps: [{ type: 'send_code_name', params: { remote_id: 'rem', name: 'off' } }],
        },
      ])
    }
  })

  it('describes the next run and how long ago the last one was', () => {
    const now = new Date(2026, 11, 3, 12, 0)
    expect(describeMoment(new Date(2026, 11, 3, 19, 0).toISOString(), now)).toBe('oggi 19:00')
    expect(describeMoment(new Date(2026, 11, 4, 7, 30).toISOString(), now)).toBe('domani 07:30')
    expect(describeMoment(new Date(2026, 11, 2, 21, 0).toISOString(), now)).toBe('ieri 21:00')
    expect(describeMoment(new Date(2026, 11, 6, 8, 0).toISOString(), now)).toBe('dom 08:00')
    expect(describeMoment(null, now)).toBe('')

    expect(describeAgo(new Date(2026, 11, 3, 11, 59, 30).toISOString(), now)).toBe('adesso')
    expect(describeAgo(new Date(2026, 11, 3, 11, 45).toISOString(), now)).toBe('15 min fa')
    expect(describeAgo(new Date(2026, 11, 3, 9, 0).toISOString(), now)).toBe('3 ore fa')
    expect(describeAgo(new Date(2026, 11, 2, 12, 0).toISOString(), now)).toBe('ieri')

    expect(outcomeKey('success')).toBe('ok')
    expect(outcomeKey('skipped')).toBe('skipped')
    expect(outcomeKey('failed')).toBe('failed')
    expect(outcomeKey('unexpected')).toBe('failed')
  })

  it('starts a new time with a row ready to be filled', () => {
    expect(emptyTime(9, 30)).toMatchObject({ hour: 9, minute: 30 })
    expect(emptyTime(9, 30).steps).toHaveLength(1)
  })
})
