// An avatar (index.md, figures): a photo cut into the brand's cells round
// its focus, and among them one small cell, its panel, just round its
// words, all one diagram (`avatar` in @cella/brand), so the panel meets
// the photo's cells across the same gutter as they meet each other. The
// panel stands at a foot corner of the box, diagonal from the photo's
// subject, the cells wrapping it; on a narrow screen, along the foot.
import { avatar, type Rect } from '@cella/brand'
import { ratio } from './engrave'
import { focusIn } from './focus'

/** Which foot corner of the box an avatar's panel stands at on a wide
 * screen. */
export type Side = 'left' | 'right'

/** A layout of an avatar: its box, its cells and its panel, as SVG paths
 * in the box, where its photo lies, and where its words stand, as
 * percentages of the box from each edge. */
export type Shape = {
  w: number
  h: number
  cells: string[]
  panel: string
  photo: Rect
  words: { top: number; right: number; bottom: number; left: number }
}

const LOOK = { pitch: 130, gutter: 13, round: 18 }
// The words' room, in the box's units, as the words are sized by its
// width: a date, a title of two lines at most and a summary of two
// beside, three below, which the panel's pad clears. Beside, they stand
// toward a foot corner, room past them on the outer side and the foot
// for a row of small cells; below, along the foot of a narrow column,
// centred
const BESIDE = { w: 1700, h: 950, words: { w: 600, h: 260 }, side: 230, foot: 210 }
const BELOW = { w: 900, h: 1250, words: { w: 520, h: 380 }, foot: 150 }

/** Where a layout's words stand, as a CSS inset. */
export const inset = ({ top, right, bottom, left }: Shape['words']) => [top, right, bottom, left].map((v) => `${v.toFixed(2)}%`).join(' ')

/** An avatar's two layouts: `beside`, its panel at the foot corner on
 * `side`, and `below`, for a narrow column, its panel along the foot. */
export async function avatarOf(photo: string, seed: number, side: Side = 'right'): Promise<{ beside: Shape; below: Shape }> {
  const { w, h, words, side: edge, foot } = BESIDE
  const x = side === 'left' ? edge : w - edge - words.w
  return {
    beside: await shape(photo, seed, w, h, { x, y: h - foot - words.h, ...words }),
    below: await shape(photo, seed, BELOW.w, BELOW.h, { x: (BELOW.w - BELOW.words.w) / 2, y: BELOW.h - BELOW.foot - BELOW.words.h, ...BELOW.words }),
  }
}

async function shape(photo: string, seed: number, w: number, h: number, words: Rect): Promise<Shape> {
  const at = await placed(photo, w, h, words)
  const focus = (await focusIn(photo, at.w, at.h)).map((f) => ({ ...f, x: f.x + at.x, y: f.y + at.y }))
  const { cells, panel } = avatar(w, h, { ...LOOK, seed, focus, words })
  const pct = (v: number, of: number) => (v / of) * 100
  return {
    w,
    h,
    cells,
    panel,
    photo: at,
    words: { top: pct(words.y, h), right: pct(w - words.x - words.w, w), bottom: pct(h - words.y - words.h, h), left: pct(words.x, w) },
  }
}

/** Where a photo lies under an avatar's cells: whole, covering the box,
 * and slid as far as it overhangs toward where its focus stands clear of
 * the words, halfway from the box's middle to the far side from them. */
async function placed(photo: string, w: number, h: number, words: Rect): Promise<Rect> {
  const r = await ratio(photo)
  const [pw, ph] = r > w / h ? [h * r, h] : [w, w / r]
  const focus = await focusIn(photo, pw, ph)
  if (!focus.length) {
    return { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph }
  }
  const mass = focus.reduce((s, f) => s + f.r * f.r, 0)
  const [fx, fy] = [focus.reduce((s, f) => s + f.x * f.r * f.r, 0) / mass, focus.reduce((s, f) => s + f.y * f.r * f.r, 0) / mass]
  const [tx, ty] = [w / 2 - (words.x + words.w / 2 - w / 2) / 2, h / 2 - (words.y + words.h / 2 - h / 2) / 2]
  const within = (v: number, lo: number) => Math.min(0, Math.max(lo, v))
  return { x: within(tx - fx, w - pw), y: within(ty - fy, h - ph), w: pw, h: ph }
}
