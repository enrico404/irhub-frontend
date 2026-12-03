import { describe, expect, it } from 'vitest'

import { mideaSample, readMidea, withMideaTemp } from './midea'

describe('midea frames', () => {
  it('reads the heat setpoints already captured from this remote', () => {
    expect(readMidea(mideaSample(22))).toMatchObject({ on: true, temp: 22, mode: 0x0c })
    expect(readMidea(mideaSample(23))).toMatchObject({ on: true, temp: 23, mode: 0x0c })
    expect(readMidea(mideaSample(21))).toMatchObject({ on: true, temp: 21 })
  })

  it('moves one degree above 23 and one degree below 22 without another capture', () => {
    const captured = mideaSample(23)
    expect(readMidea(withMideaTemp(captured, 24))?.temp).toBe(24)
    expect(readMidea(withMideaTemp(captured, 22))?.temp).toBe(22)
    expect(readMidea(withMideaTemp(captured, 21))?.temp).toBe(21)
    expect(readMidea(withMideaTemp(mideaSample(22), 30))?.temp).toBe(30)
    expect(readMidea(withMideaTemp(mideaSample(22), 17))?.temp).toBe(17)
  })
})
