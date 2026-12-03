const TICK_US = 32.84

const TEMP_NIBBLE: Record<number, number> = {
  17: 0x0,
  18: 0x1,
  19: 0x3,
  20: 0x2,
  21: 0x6,
  22: 0x7,
  23: 0x5,
  24: 0x4,
  25: 0xc,
  26: 0xd,
  27: 0x9,
  28: 0x8,
  29: 0xa,
  30: 0xb,
}

const NIBBLE_TEMP = new Map<number, number>(
  Object.entries(TEMP_NIBBLE).map(([temp, nibble]) => [nibble, Number(temp)]),
)

export interface MideaState {
  on: boolean
  temp: number | null
  mode: number
}

export function readMidea(frameHex: string): MideaState | null {
  const bytes = mideaBytes(frameHex, 0xb2)
  if (!bytes) return null
  return {
    on: (bytes[2] & 0x0f) === 0x0f,
    temp: NIBBLE_TEMP.get(bytes[4] >> 4) ?? null,
    mode: bytes[4] & 0x0f,
  }
}

export function readMideaFollowMe(frameHex: string): { tailByte: number } | null {
  const bytes = mideaBytes(frameHex, 0xba)
  if (!bytes) return null
  return { tailByte: bytes[4] }
}

export function withMideaTemp(frameHex: string, temp: number): string {
  const pulses = decodePulses(frameHex)
  const extracted = extractBits(pulses)
  const bytes = bytesFromBits(extracted.bits)
  if (!bytes || TEMP_NIBBLE[temp] === undefined) throw new Error('unsupported temperature')
  const next = (TEMP_NIBBLE[temp] << 4) | (bytes[4] & 0x0f)
  bytes[4] = next
  bytes[5] = (~next) & 0xff
  const updated = bitsFromBytes(bytes)
  const desired = extracted.bits.length >= 96 ? [...updated, ...updated] : updated
  return encodePulses(replaceBits(pulses, desired, extracted.zero, extracted.one))
}

/** Fan speed is the high nibble of the third byte; 3 is also what plain power carries. */
export const FAN_NIBBLE: Record<string, number> = { auto: 0xb, '1': 0x9, '2': 0x5, '3': 0x3 }

export function withMideaFan(frameHex: string, level: string): string {
  const nibble = FAN_NIBBLE[level]
  if (nibble === undefined) throw new Error('unsupported fan speed')
  const pulses = decodePulses(frameHex)
  const extracted = extractBits(pulses)
  const bytes = bytesFromBits(extracted.bits)
  if (!bytes) throw new Error('not a midea frame')
  bytes[2] = (nibble << 4) | (bytes[2] & 0x0f)
  bytes[3] = (~bytes[2]) & 0xff
  const updated = bitsFromBytes(bytes)
  const desired = extracted.bits.length >= 96 ? [...updated, ...updated] : updated
  return encodePulses(replaceBits(pulses, desired, extracted.zero, extracted.one))
}

export function mideaSample(temp: number): string {
  const tempByte = (TEMP_NIBBLE[temp] << 4) | 0x0c
  const bytes = [0xb2, 0x4d, 0x3f, 0xc0, tempByte, (~tempByte) & 0xff]
  const pulses: number[] = []
  for (let copy = 0; copy < 2; copy += 1) {
    pulses.push(4500, 4500)
    for (const bit of bitsFromBytes(bytes)) pulses.push(560, bit ? 1680 : 560)
    pulses.push(560, 4500)
  }
  return encodePulses(pulses)
}

function mideaBytes(frameHex: string, lead = 0xb2): number[] | null {
  try {
    const extracted = extractBits(decodePulses(frameHex))
    return bytesFromBits(extracted.bits, lead)
  } catch {
    return null
  }
}

function bytesFromBits(bits: number[], lead = 0xb2): number[] | null {
  if (bits.length < 48) return null
  const bytes: number[] = []
  for (let start = 0; start < 48; start += 8) {
    let value = 0
    for (let offset = 0; offset < 8; offset += 1) value = (value << 1) | bits[start + offset]
    bytes.push(value)
  }
  const complements = bytes[0] === lead
    && bytes[1] === ((~bytes[0]) & 0xff)
    && bytes[3] === ((~bytes[2]) & 0xff)
    && bytes[5] === ((~bytes[4]) & 0xff)
  return complements ? bytes : null
}

function bitsFromBytes(bytes: number[]): number[] {
  const bits: number[] = []
  for (const byte of bytes) {
    for (let shift = 7; shift >= 0; shift -= 1) bits.push((byte >> shift) & 1)
  }
  return bits
}

function extractBits(pulses: number[]): { bits: number[]; zero: number; one: number } {
  const bits: number[] = []
  const zeros: number[] = []
  const ones: number[] = []
  for (let index = 0; index + 1 < pulses.length; index += 2) {
    const mark = pulses[index]
    const space = pulses[index + 1]
    if (mark > 2000 || space > 3000) continue
    if (space > mark * 2) {
      bits.push(1)
      ones.push(space)
    } else {
      bits.push(0)
      zeros.push(space)
    }
  }
  return { bits, zero: middle(zeros, 560), one: middle(ones, 1680) }
}

function replaceBits(pulses: number[], bits: number[], zero: number, one: number): number[] {
  const next = pulses.slice()
  let cursor = 0
  for (let index = 0; index + 1 < next.length && cursor < bits.length; index += 2) {
    const mark = next[index]
    const space = next[index + 1]
    if (mark > 2000 || space > 3000) continue
    next[index + 1] = bits[cursor] ? one : zero
    cursor += 1
  }
  return next
}

function middle(values: number[], fallback: number): number {
  if (values.length === 0) return fallback
  const sorted = [...values].sort((left, right) => left - right)
  return sorted[Math.floor(sorted.length / 2)]
}

function decodePulses(frameHex: string): number[] {
  const data = bytesFromHex(frameHex)
  const pulses: number[] = []
  let index = 4
  const end = Math.min(256 * data[3] + data[2] + 4, data.length)
  while (index < end) {
    let chunk = data[index]
    index += 1
    if (chunk === 0) {
      chunk = 256 * data[index] + data[index + 1]
      index += 2
    }
    pulses.push(Math.trunc(chunk * TICK_US))
  }
  return pulses
}

function encodePulses(pulses: number[]): string {
  const result = [0x26, 0, 0, 0]
  for (const pulse of pulses) {
    const ticks = Math.floor(pulse / TICK_US)
    const div = Math.floor(ticks / 256)
    const mod = ticks % 256
    if (div) result.push(0, div)
    result.push(mod)
  }
  const length = result.length - 4
  result[2] = length & 0xff
  result[3] = (length >> 8) & 0xff
  return result.map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function bytesFromHex(frameHex: string): Uint8Array {
  const bytes = new Uint8Array(frameHex.length / 2)
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(frameHex.slice(index * 2, index * 2 + 2), 16)
  }
  return bytes
}
