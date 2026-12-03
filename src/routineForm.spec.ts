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
  outcomeKey,
  profileChoices,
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

  it('labels a profile with its device so two names never look the same', () => {
    expect(
      profileChoices(
        [{ id: 'prof', name: 'Segui', device_id: 'dev' }],
        { dev: 'Soggiorno' },
      ),
    ).toEqual([{ id: 'prof', label: 'Segui · Soggiorno' }])
  })

  it('builds a morning routine with two times and three actions', () => {
    const result = buildPayload({
      name: '  Mattina  ',
      times: [
        { hour: 7, minute: 0 },
        { hour: 19, minute: 30 },
      ],
      days: [4, 0],
      steps: [
        { ...emptyStep('climate'), remoteId: 'rem', temperature: 22, thenFollow: true },
        { ...emptyStep('remote'), remoteId: 'rem', name: 'power' },
        { ...emptyStep('wait'), seconds: 5 },
      ],
      recover: true,
      profileDevice: { prof: 'dev' },
      remoteDevice: { rem: 'dev' },
    })

    expect(result).toEqual({
      payload: {
        name: 'Mattina',
        triggers: [
          { weekdays: [0, 4], hour: 7, minute: 0 },
          { weekdays: [0, 4], hour: 19, minute: 30 },
        ],
        steps: [
          { type: 'climate_temp', params: { remote_id: 'rem', temperature_c: 22 } },
          { type: 'follow_me_enable', params: { profile_id: 'prof' } },
          { type: 'send_code_name', params: { remote_id: 'rem', name: 'power' } },
          { type: 'wait', params: { seconds: 5 } },
        ],
        recoverWithinMinutes: 15,
      },
    })
  })

  it('keeps the degrees inside the range the air conditioner understands', () => {
    const result = buildPayload({
      name: 'Caldo',
      times: [{ hour: 6, minute: 15 }],
      days: [0],
      steps: [{ ...emptyStep('climate'), remoteId: 'rem', temperature: 40 }],
      recover: false,
      profileDevice: {},
      remoteDevice: {},
    })

    expect(result).toMatchObject({
      payload: { steps: [{ type: 'climate_temp', params: { temperature_c: 30 } }] },
    })
  })

  it('says what is missing instead of saving a routine that does nothing', () => {
    const base = {
      name: 'Prova',
      times: [{ hour: 7, minute: 0 }],
      days: [0],
      steps: [emptyStep('remote')],
      recover: false,
      profileDevice: {},
      remoteDevice: {},
    }

    expect(buildPayload({ ...base, name: ' ' })).toEqual({ problem: 'needName' })
    expect(buildPayload({ ...base, times: [] })).toEqual({ problem: 'needTime' })
    expect(buildPayload({ ...base, days: [] })).toEqual({ problem: 'needDay' })
    expect(buildPayload({ ...base, steps: [] })).toEqual({ problem: 'needAction' })
    expect(buildPayload(base)).toEqual({ problem: 'needRemote' })
    expect(buildPayload({ ...base, steps: [emptyStep('climate')] })).toEqual({
      problem: 'needClimate',
    })
    expect(buildPayload({ ...base, steps: [emptyStep('follow')] })).toEqual({
      problem: 'needFollow',
    })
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
          { weekdays: [0], hour: 7, minute: 5 },
          { weekdays: [0], hour: 19, minute: 0 },
        ],
        steps: [],
        next_run_at: null,
        recent_runs: [],
      }),
    ).toBe('07:05 · 19:00')
  })

  it('reads a saved routine back into the composer, folding Follow Me into the climate row', () => {
    const saved: Routine = {
      id: 'r',
      name: 'Mattina',
      enabled: true,
      timezone: 'Europe/Rome',
      recover_within_minutes: 15,
      triggers: [
        { weekdays: [0, 1, 2, 3, 4], hour: 19, minute: 0 },
        { weekdays: [0, 1, 2, 3, 4], hour: 7, minute: 0 },
      ],
      steps: [
        { type: 'climate_temp', params: { remote_id: 'rem', temperature_c: 24 } },
        { type: 'follow_me_enable', params: { profile_id: 'prof' } },
        { type: 'wait', params: { seconds: 45 } },
      ],
      next_run_at: null,
      recent_runs: [],
    }

    const draft = draftFrom(saved)

    expect(draft.name).toBe('Mattina')
    expect(draft.times).toEqual([
      { hour: 7, minute: 0 },
      { hour: 19, minute: 0 },
    ])
    expect(draft.days).toEqual([0, 1, 2, 3, 4])
    expect(draft.recover).toBe(true)
    expect(draft.steps).toHaveLength(2)
    expect(draft.steps[0]).toMatchObject({
      kind: 'climate',
      remoteId: 'rem',
      temperature: 24,
      thenFollow: true,
    })
    expect(draft.steps[1]).toMatchObject({ kind: 'wait', seconds: 45 })

    // Round trip: the draft rebuilds the same request body.
    const rebuilt = buildPayload({
      name: draft.name,
      times: draft.times,
      days: draft.days,
      steps: draft.steps,
      recover: draft.recover,
      profileDevice: { prof: 'dev' },
      remoteDevice: { rem: 'dev' },
    })
    expect('payload' in rebuilt).toBe(true)
    if ('payload' in rebuilt) {
      expect(rebuilt.payload.steps).toEqual([
        { type: 'climate_temp', params: { remote_id: 'rem', temperature_c: 24 } },
        { type: 'follow_me_enable', params: { profile_id: 'prof' } },
        { type: 'wait', params: { seconds: 45 } },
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
})
