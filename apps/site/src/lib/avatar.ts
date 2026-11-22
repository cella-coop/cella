// An avatar (index.md, figures): a photo cut into a cluster of the
// brand's cells round its focus, and laid over the cluster's foot corner
// a panel round its words (`avatar` in @cella/brand): the bounds of the
// two overlap by about a third of the panel's, and every cell is cut a gutter
// clear of the panel, as the cells keep a gutter from each other. The
// brand lays the panel at the cluster's foot right; an avatar that wants
// it at the foot left mirrors the cells, never the photo, which keeps its
// own way round.
import { avatar, type Rect } from '@cella/brand'
import { ratio } from './engrave'
import { focusIn } from './focus'

/** Which foot corner of its cluster an avatar's panel stands at. */
export type Side = 'left' | 'right'

/** A layout of an avatar: its box, which may start off the origin, its
 * cells and its panel, as SVG paths, where its photo lies, and where its
 * words stand, as percentages of the box from each edge. */
export type Shape = {
  box: Rect
  cells: string[]
  panel: string
  photo: Rect
  words: { top: number; right: number; bottom: number; left: number }
}

const LOOK = { pitch: 130, gutter: 13, round: 18 }
// The cluster's box, the words' room in its units, as the words are
// sized by the avatar's width, and how much of the panel's width lies
// over the cluster's bounds, the panel standing round that room, its
// bounds overlapping the cluster's by the brand's OVERLAP, about a third
// of the panel's. Beside: a date, a title of one line and a summary of
// two, the panel's top left corner over the cluster's foot right corner,
// as much of its width as of its height. Below, in a narrow column: a
// title of two lines and a summary of three, three quarters of the
// panel's width over the cluster and the height that makes the overlap,
// so it stands mostly under the cluster and the column holds its words
const BESIDE: Fit = { w: 1300, h: 760, words: { w: 600, h: 210 } }
const BELOW: Fit = { w: 800, h: 800, words: { w: 560, h: 370 }, tuck: 0.75 }
type Fit = { w: number; h: number; words: { w: number; h: number }; tuck?: number }

/** Where a layout's words stand, as a CSS inset. */
export const inset = ({ top, right, bottom, left }: Shape['words']) => [top, right, bottom, left].map((v) => `${v.toFixed(2)}%`).join(' ')

/** An avatar's two layouts: `beside`, its panel at the foot corner on
 * `side`, and `below`, for a narrow column, its panel mostly under the
 * cluster on that side. */
export async function avatarOf(photo: string, seed: number, side: Side = 'right'): Promise<{ beside: Shape; below: Shape }> {
  return { beside: await shape(photo, seed, side, BESIDE), below: await shape(photo, seed, side, BELOW) }
}

async function shape(photo: string, seed: number, side: Side, { w, h, words, tuck }: Fit): Promise<Shape> {
  const left = side === 'left'
  const at = await placed(photo, w, h, left)
  // the focus where the brand lays it, mirrored with the panel
  const focus = (await focusIn(photo, at.w, at.h)).map((f) => ({ ...f, x: left ? w - (f.x + at.x) : f.x + at.x, y: f.y + at.y }))
  const a = avatar(w, h, { ...LOOK, seed, focus, words, tuck })
  const flip = (r: Rect): Rect => (left ? { ...r, x: w - r.x - r.w } : r)
  const [box, text] = [flip(a.box), flip(a.words)]
  const pct = (v: number, of: number) => (v / of) * 100
  return {
    box,
    cells: left ? a.cells.map((d) => mirrored(d, w)) : a.cells,
    panel: left ? mirrored(a.panel, w) : a.panel,
    photo: at,
    words: {
      top: pct(text.y - box.y, box.h),
      right: pct(box.x + box.w - text.x - text.w, box.w),
      bottom: pct(box.y + box.h - text.y - text.h, box.h),
      left: pct(text.x - box.x, box.w),
    },
  }
}

// a path mirrored across the cluster's box: its numbers are its points,
// x then y
const mirrored = (d: string, w: number) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x: string, y: string) => `${(w - Number(x)).toFixed(1)} ${y}`)

/** Where a photo lies under an avatar's cells: whole, covering the
 * cluster's box, and slid as far as it overhangs to put its focus up and
 * away from the panel's corner. */
async function placed(photo: string, w: number, h: number, left: boolean): Promise<Rect> {
  const r = await ratio(photo)
  const [pw, ph] = r > w / h ? [h * r, h] : [w, w / r]
  const focus = await focusIn(photo, pw, ph)
  if (!focus.length) {
    return { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph }
  }
  const mass = focus.reduce((s, f) => s + f.r * f.r, 0)
  const [fx, fy] = [focus.reduce((s, f) => s + f.x * f.r * f.r, 0) / mass, focus.reduce((s, f) => s + f.y * f.r * f.r, 0) / mass]
  const [tx, ty] = [w * (left ? 0.58 : 0.42), h * 0.42]
  const within = (v: number, lo: number) => Math.min(0, Math.max(lo, v))
  return { x: within(tx - fx, w - pw), y: within(ty - fy, h - ph), w: pw, h: ph }
}
