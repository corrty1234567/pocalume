export const toneLabels = {
  saturation: '飽和度',
  brightness: '亮度',
  highlights: '亮部',
  temperature: '色溫',
}
export type Tone = Record<keyof typeof toneLabels, number>
export const toneKeys = Object.keys(toneLabels) as (keyof Tone)[]
export const neutralTone: Tone = { saturation: 0, brightness: 0, highlights: 0, temperature: 0 }

// Adjust the cropped sRGB pixels in place. The clamped array handles channel
// limits after all four adjustments, leaving the alpha channel unchanged.
export function adjustPixels(pixels: Uint8ClampedArray, tone: Tone) {
  const saturation = 1 + tone.saturation / 100
  const brightness = tone.brightness * 1.1
  const highlights = tone.highlights * 0.72
  const temperature = tone.temperature * 0.45
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2]
    const luma = r * 0.2126 + g * 0.7152 + b * 0.0722
    // Smoothly weight highlights so the shadows stay untouched. Ease the
    // warm/cool tint towards black to avoid coloring the deepest shadows.
    const amount = Math.max(0, (luma - 100) / 155)
    const light = luma + brightness + highlights * amount * amount * (3 - 2 * amount)
    const warmth = temperature * Math.min(1, luma / 96)
    pixels[i] = light + (r - luma) * saturation + warmth
    pixels[i + 1] = light + (g - luma) * saturation
    pixels[i + 2] = light + (b - luma) * saturation - warmth
  }
}
