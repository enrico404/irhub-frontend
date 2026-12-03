import { describe, expect, it } from 'vitest'

import { mideaSample, readMidea, withMideaFan, withMideaTemp } from './midea'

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

  it('writes the fan speed into the third byte and keeps the temperature', () => {
    const base = mideaSample(21)

    for (const [level, nibble] of [
      ['1', 0x9],
      ['2', 0x5],
      ['3', 0x3],
      ['auto', 0xb],
    ] as const) {
      const written = withMideaFan(base, level)
      const bytes = fanBytes(written)
      // The fan nibble is the high half of the third byte, with its complement after.
      expect(bytes[2] >> 4).toBe(nibble)
      expect(bytes[3]).toBe((~bytes[2]) & 0xff)
      // The temperature is untouched by a fan change.
      expect(readMidea(written)).toMatchObject({ on: true, temp: 21 })
    }
  })

  it('keeps both the chosen fan and the new temperature in one frame', () => {
    const written = withMideaTemp(withMideaFan(mideaSample(21), '2'), 25)

    const bytes = fanBytes(written)
    expect(bytes[2] >> 4).toBe(0x5) // fan 2 survived the temperature rewrite
    expect(readMidea(written)).toMatchObject({ on: true, temp: 25 })
  })
})

/** The six command bytes of a Midea frame, read straight from the pulses. */
function fanBytes(frameHex: string): number[] {
  const data = frameHex.match(/../g)!.map((pair) => Number.parseInt(pair, 16))
  const pulses: number[] = []
  let index = 4
  const end = Math.min(256 * data[3]! + data[2]! + 4, data.length)
  while (index < end) {
    let chunk = data[index]!
    index += 1
    if (chunk === 0) {
      chunk = 256 * data[index]! + data[index + 1]!
      index += 2
    }
    pulses.push(chunk * 32.84)
  }

  const bits: number[] = []
  for (let at = 0; at + 1 < pulses.length; at += 2) {
    const mark = pulses[at]!
    const space = pulses[at + 1]!
    if (mark > 2000 || space > 3000) continue
    bits.push(space > mark * 2 ? 1 : 0)
    if (bits.length === 48) break
  }

  const bytes: number[] = []
  for (let start = 0; start < 48; start += 8) {
    let value = 0
    for (let offset = 0; offset < 8; offset += 1) value = (value << 1) | bits[start + offset]!
    bytes.push(value)
  }
  return bytes
}
