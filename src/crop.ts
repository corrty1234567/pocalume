import type { Transform } from './model'
export const ratio = 11 / 17
export const fresh = (card: boolean): Transform => ({
  x: 0,
  y: 0,
  zoom: 1,
  angle: 0,
  flipX: false,
  flipY: false,
  ratio: card ? ratio : 1,
})
const clamp = (x: number, max: number) => Math.min(max, Math.max(-max, x))
// Project the crop corners onto the rotated image axes. The allowed translation
// on each axis is half of the excess image extent along that axis.
export function frame(w: number, h: number, t: Transform, width: number) {
  const height = width / t.ratio
  const a = (t.angle * Math.PI) / 180,
    cos = Math.cos(a),
    sin = Math.sin(a)
  const rw = Math.abs(cos) * width + Math.abs(sin) * height
  const rh = Math.abs(sin) * width + Math.abs(cos) * height
  const scale = Math.max(rw / w, rh / h) * t.zoom
  const u = clamp(t.x * width * cos + t.y * height * sin, Math.max(0, (w * scale - rw) / 2))
  const v = clamp(-t.x * width * sin + t.y * height * cos, Math.max(0, (h * scale - rh) / 2))
  const x = u * cos - v * sin,
    y = u * sin + v * cos
  return { height, scale, a, x, y, transform: { ...t, x: x / width, y: y / height } }
}
