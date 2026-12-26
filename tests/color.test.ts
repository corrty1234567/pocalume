import test from 'node:test'
import assert from 'node:assert/strict'
import { adjustPixels, neutralTone, toneKeys, type Tone } from '../src/color'
import { fresh } from '../src/crop'
import { validate } from '../src/validation'
import { fixture } from './fixtures'

function color(rgb: number[], tone: Partial<Tone>) {
  const pixels = new Uint8ClampedArray([...rgb, 127])
  adjustPixels(pixels, { ...neutralTone, ...tone })
  assert.equal(pixels[3], 127)
  return Array.from(pixels.slice(0, 3))
}

test('photo adjustments preserve alpha and neutral RGB and distinguish saturation and temperature', () => {
  const rgb = [174, 100, 62]
  assert.deepEqual(color(rgb, {}), rgb)
  const gray = color(rgb, { saturation: -100 })
  assert.equal(new Set(gray).size, 1)
  const vivid = color(rgb, { saturation: 100 })
  assert.ok(vivid[0] > rgb[0] && vivid[2] < rgb[2])
  const neutral = [110, 110, 110]
  const warm = color(neutral, { temperature: 100 })
  const cool = color(neutral, { temperature: -100 })
  assert.ok(warm[0] > warm[2] && cool[0] < cool[2])
})

test('highlights affect light tones while brightness also affects shadows', () => {
  const shadow = [60, 55, 30]
  const light = [210, 200, 205]
  for (const sign of [-1, 1]) {
    assert.deepEqual(color(shadow, { highlights: sign * 100 }), shadow)
    assert.ok((color(light, { highlights: sign * 100 })[0] - light[0]) * sign > 0)
    assert.ok((color(shadow, { brightness: sign * 100 })[0] - shadow[0]) * sign > 0)
  }
})

test('backups accept original crops and bounded color adjustments', () => {
  const lib = fixture()
  const crop = fresh(true)
  lib.cards[0].front!.crop = crop
  validate(lib)
  for (const key of toneKeys) {
    for (const value of [-100, 0, 100]) {
      crop.tone = { ...neutralTone, [key]: value }
      assert.equal(validate(lib).cards[0].front?.crop?.tone?.[key], value)
    }
    for (const value of [-101, 101, NaN]) {
      crop.tone = { ...neutralTone, [key]: value }
      assert.throws(() => validate(lib))
    }
  }
})
