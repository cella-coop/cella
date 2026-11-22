// The brand's cells beyond the mark: a cluster of them that a picture is
// cut into, and a lone cell for a marker. A cluster is a power diagram, a
// Voronoi diagram whose seeds weigh their disk's area, so a big seed owns
// a big cell: the disks' radii follow a power law, a few large and a long
// tail of small, the large gathered in the middle, and the cluster's edge
// a lobed blob with a tail, never its box. Given a picture's focus, the
// regions it is of, the largest cells are seeded on them, each holding
// its region whole and centred, and the rest shrink away from them;
// given a silhouette, an organic one or a mask's, the cells fill that.

import { clipHalf, rng, roundedPath, type Point } from './mark.ts'
import { organic, type Field, type Organic } from './silhouette.ts'

/** A cluster's outline: the lobed blob, an organic shape by name, or a
 * signed distance in the box's units, negative inside, with how deep in
 * it the cells reach their full size. */
export type Silhouette = 'blob' | Organic | { kind: Organic; limbs?: number } | { field: Field; depth?: number }

/** A region of a cluster's box, its centre and radius in the box's units. */
export type Focus = { x: number; y: number; r: number }

export type ClusterOptions = {
  /** The typical cell's size, in the box's units. */
  pitch: number
  /** The cut between two cells, the same between any two. */
  gutter: number
  /** A corner's rounding, at most. */
  round: number
  seed: number
  /** The share of the rim's cells left out, so the edge breaks. */
  drop?: number
  /** A side the cluster runs off, past the box's edge. */
  bleed?: 'l' | 'r' | null
  silhouette?: Silhouette
  /** What the picture is of: regions of the box, each held whole by one
   * of the largest cells, centred in it, the cells shrinking away. */
  focus?: Focus[]
  /** How many of the loose cells past the rim stay, against the default. */
  loose?: number
}

const f = (v: number) => v.toFixed(1)

/** How far a cell may reach from its seed, in its disk's radii, and the
 * sides of the polygon that bounds it. */
const REACH = 1.5

/** How far toward the edge it bleeds off a cluster's middle may stand, a
 * share of the box's width. */
const HUB = 0.55

/** How large a cell far from any focus may grow, a share of the largest's
 * size: its cap a little over the smallest disk, (rmin / rmax) ** (1 / 1.6)
 * being 0.31, so small disks still fill the background. */
const FAR = 0.42
const REACH_SIDES = 14

/** A cluster's cells, as SVG paths, in a box w by h. */
export function cluster(w: number, h: number, options: ClusterOptions): string[] {
  return diagram(w, h, options).cells
}

/** A rectangle of a box, its corner and its size, in the box's units. */
export type Rect = { x: number; y: number; w: number; h: number }

/** An avatar's layout: a picture's cluster and, at its foot corner, one
 * small cell, its panel, cut round its words. */
export type AvatarOptions = Omit<ClusterOptions, 'bleed' | 'silhouette'> & {
  /** The words' size; the panel is cut round them where it stands. */
  words: { w: number; h: number }
  /** The least room between the words and the panel's sides, a third of
   * a pitch unless given. */
  pad?: number
  /** How much of the panel's width stands inside the cluster's bounds,
   * a half unless given; as much of its height does as makes the two
   * overlap by a quarter of the panel's bounds. */
  tuck?: number
}

/** An avatar: its cells and its panel as SVG paths, where its words
 * stand, the bounds of its cells and of its panel, and the box round both,
 * which runs past the cluster's box. */
export type Avatar = { cells: string[]; panel: string; words: Rect; cluster: Rect; plate: Rect; box: Rect }

/** How much of a panel's bounds an avatar's cluster's overlap, and how
 * far its sides bow out past its words' room at their middles, in
 * pitches. */
const QUARTER = 0.25
const BOW = 0.2

/** An avatar's cells and its panel, the panel always at the cluster's
 * foot right: a page that wants it at the foot left mirrors the paths,
 * never the picture. The cells are a cluster in the box w by h, its lobed
 * blob, its tail toward the panel, larger toward the picture's focus,
 * which is seated clear of where the panel stands; the blob holds the
 * corner the panel tucks into whole, so its cells meet the panel full
 * grown. The panel is one more cell of the diagram, just round its words:
 * where it meets the cluster each of its sides is an edge it shares with
 * the cell across it, a gutter apart, and where it faces away its sides
 * are its own facets, tilted or bent and some corners cut, `pad` and a
 * gutter clear of the words, so it reads as one more cell and never a
 * card. It stands diagonal from the cluster: the bounds of the two
 * overlap by a quarter of the panel's, its top left corner tucked into
 * the cluster's foot right, `tuck` of its width by a quarter over `tuck`
 * of its height, the rest past it. */
export function avatar(w: number, h: number, options: AvatarOptions): Avatar {
  const { words, pad = options.pitch / 4, tuck = 0.5, pitch, gutter, round, seed } = options
  // the words' room: the words `pad` clear all round, its corners cut as
  // a disk's would round them and its sides bowed out by BOW, so the
  // cells along a side meet it each at its own angle, a facet apiece,
  // never one straight wall; and the panel's outer sides, a little past
  // it, where no cell meets them
  const c = pad * (1 - Math.SQRT1_2)
  const corners: Point[] = [
    [-pad + c, -pad], [words.w + pad - c, -pad], [words.w + pad, -pad + c], [words.w + pad, words.h + pad - c],
    [words.w + pad - c, words.h + pad], [-pad + c, words.h + pad], [-pad, words.h + pad - c], [-pad, -pad + c],
  ]
  const bow = pitch * BOW
  const core = corners.flatMap((a, k): Point[] => {
    const b = corners[(k + 1) % corners.length]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    // the chamfers stay straight
    if (k % 2 === 1) {
      return [a]
    }
    // outward, the polygon winding clockwise
    const [nx, ny] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
    return Array.from({ length: 12 }, (_, i): Point => {
      const u = i / 12
      const out = bow * 4 * u * (1 - u)
      return [a[0] + (b[0] - a[0]) * u + nx * out, a[1] + (b[1] - a[1]) * u + ny * out]
    })
  })
  // past the bowed room where it faces the cluster, up and left, lest it
  // cut short a side the cells share; only a gutter past the words' room
  // where it faces away
  const outer = around({ x: 0, y: 0, ...words }, (nx, ny) => pad + gutter / 2 + (nx + ny < -0.2 ? bow : 0), pitch, seed)
  const ob = extent([{ poly: outer, round }])
  const moved = (poly: Point[], x: number, y: number): Point[] => poly.map(([px, py]) => [px + x, py + y])
  // where the words stand were the panel's outer bounds to stand tucked
  // into the cluster's box
  const [gx, gy] = [w - ob.w * tuck - ob.x, h - (ob.h * QUARTER) / tuck - ob.y]
  // the focus keeps clear of there, and a pitch further in; the blob
  // holds the corner the panel tucks into, and a pitch round it, whole,
  // so its cells meet the panel full grown, its tail toward it
  const [qx, qy] = [gx + ob.x - pitch, gy + ob.y - pitch]
  const hold = (x: number, y: number) => Math.hypot(Math.max(0, qx - x), Math.max(0, qy - y)) / (pitch * 1.5)
  const { against } = diagram(w, h, { ...options, silhouette: 'blob' }, moved(outer, gx - pitch, gy - pitch), Math.PI / 4, hold)
  // the panel tucked into the cluster's bounds, which it cuts in turn as
  // they cut it, so it is set again on the bounds they leave until it
  // holds, or else where it came nearest
  const lay = (x: number, y: number) => {
    const { cells, panel } = against(moved(outer, x, y), moved(core, x, y))
    const [cb, pb] = [extent(cells), extent([{ poly: panel, round }])]
    const ow = Math.max(0, Math.min(cb.x + cb.w, pb.x + pb.w) - Math.max(cb.x, pb.x))
    const oh = Math.max(0, Math.min(cb.y + cb.h, pb.y + pb.h) - Math.max(cb.y, pb.y))
    return { x, y, cells, panel, cb, pb, off: Math.abs((ow * oh) / (pb.w * pb.h) - QUARTER) }
  }
  let [x, y] = [gx, gy]
  let best = lay(x, y)
  let now = best
  for (let k = 0; k < 24 && best.off > 0.0005; k++) {
    const { cb, pb } = now
    const [dx, dy] = [cb.x + cb.w - pb.w * tuck - pb.x, cb.y + cb.h - (pb.h * QUARTER) / tuck - pb.y]
    // halfway after a few, lest it swing between two bounds
    const step = k < 4 ? 1 : k < 12 ? 0.5 : 0.25
    ;[x, y] = [x + dx * step, y + dy * step]
    now = lay(x, y)
    if (now.off < best.off) {
      best = now
    }
  }
  // where it swung and never held, sought along its width from the
  // nearest it came
  const base = best
  for (let dx = -pitch * 0.6; dx <= pitch * 0.6 && best.off > 0.005; dx += 4) {
    const at = lay(base.x + dx, base.y)
    if (at.off < best.off) {
      best = at
    }
  }
  const { cells, panel, cb: cluster, pb: plate } = best
  const [x0, y0] = [Math.min(cluster.x, plate.x), Math.min(cluster.y, plate.y)]
  const [x1, y1] = [Math.max(cluster.x + cluster.w, plate.x + plate.w), Math.max(cluster.y + cluster.h, plate.y + plate.h)]
  return {
    cells: cells.map(({ poly, round: r }) => roundedPath(poly, r, f)),
    panel: roundedPath(panel, round, f),
    words: { x: best.x, y: best.y, ...words },
    cluster,
    plate,
    box: { x: x0 - 2, y: y0 - 2, w: x1 - x0 + 4, h: y1 - y0 + 4 },
  }
}


/** The bounds of polygons as their rounded paths draw them. */
function extent(shapes: { poly: Point[]; round: number }[]): Rect {
  const b = [Infinity, Infinity, -Infinity, -Infinity]
  const add = (x: number, y: number) => {
    b[0] = Math.min(b[0], x)
    b[1] = Math.min(b[1], y)
    b[2] = Math.max(b[2], x)
    b[3] = Math.max(b[3], y)
  }
  for (const { poly, round } of shapes) {
    poly.forEach((p, k) => {
      const a = poly[(k - 1 + poly.length) % poly.length]
      const c = poly[(k + 1) % poly.length]
      const [la, lc] = [Math.hypot(a[0] - p[0], a[1] - p[1]), Math.hypot(c[0] - p[0], c[1] - p[1])]
      const r = Math.min(round, la / 2, lc / 2)
      const p1 = [p[0] + ((a[0] - p[0]) / la) * r, p[1] + ((a[1] - p[1]) / la) * r]
      const p2 = [p[0] + ((c[0] - p[0]) / lc) * r, p[1] + ((c[1] - p[1]) / lc) * r]
      // the corner's curve, sampled
      for (let t = 0; t <= 1; t += 0.125) {
        const [u, v, s] = [(1 - t) ** 2, 2 * t * (1 - t), t * t]
        add(u * p1[0] + v * p[0] + s * p2[0], u * p1[1] + v * p[1] + s * p2[1])
      }
    })
  }
  return { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] }
}

/** How far a panel's sides stand past its least room, at most, in
 * pitches, and how steeply a side tilts off the words' own, in degrees,
 * enough to read as a cell's angles and shallow enough that the panel
 * keeps close round its words. */
const SLACK = 0.1
const SLOPE: [number, number] = [1.5, 4]

/** A panel round its words: each of its four sides one facet tilted
 * either way or two bent at a point, and some of its corners cut off,
 * each side a line its `pad` clear of the words and a little more, so the
 * panel is convex as a cell is and lopsided as one is, never mirrored. */
function around(words: Rect, pad: (nx: number, ny: number) => number, pitch: number, seed: number): Point[] {
  const rand = rng(seed * 13 + 5)
  const corners: Point[] = [[words.x, words.y], [words.x + words.w, words.y], [words.x + words.w, words.y + words.h], [words.x, words.y + words.h]]
  const tilt = () => SLOPE[0] + rand() * (SLOPE[1] - SLOPE[0])
  // a square far round the words, which the sides cut down
  const far = words.w + words.h + pitch * 4
  let poly: Point[] = [[words.x - far, words.y - far], [words.x + far, words.y - far], [words.x + far, words.y + far], [words.x - far, words.y + far]]
  // a side facing nx, ny, as far out as the words reach that way, and its
  // pad and a little more past them
  const side = (deg: number, more: number) => {
    const [nx, ny] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
    const at = Math.max(...corners.map(([x, y]) => x * nx + y * ny)) + pad(nx, ny) + more
    poly = poly.length >= 3 ? clipHalf(poly, nx * at, ny * at, nx, ny) : poly
  }
  for (const deg of [0, 90, 180, 270]) {
    if (rand() < 0.6) {
      side(deg + tilt(), rand() * pitch * SLACK)
      side(deg - tilt(), rand() * pitch * SLACK)
    } else {
      side(deg + (rand() < 0.5 ? 1 : -1) * tilt(), rand() * pitch * SLACK)
    }
  }
  for (const deg of [45, 135, 225, 315]) {
    if (rand() < 0.6) {
      side(deg + (rand() - 0.5) * 30, rand() * pitch * SLACK * 0.5)
    }
  }
  return poly
}

/** How far a point stands from a convex polygon, 0 inside it, and the
 * nearest point of it. */
function reach(poly: Point[], x: number, y: number): { d: number; q: Point } {
  let best = { d: Infinity, q: [x, y] as Point }
  let inside = true
  poly.forEach((a, k) => {
    const b = poly[(k + 1) % poly.length]
    const [ex, ey] = [b[0] - a[0], b[1] - a[1]]
    // the polygon winds clockwise in the box's units, y down
    if (ex * (y - a[1]) - ey * (x - a[0]) < 0) {
      inside = false
    }
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey)))
    const q: Point = [a[0] + ex * t, a[1] + ey * t]
    const d = Math.hypot(x - q[0], y - q[1])
    if (d < best.d) {
      best = { d, q }
    }
  })
  return inside ? { d: 0, q: [x, y] } : best
}

/** A cluster's cells, and how to cut those kept against a panel. Its
 * seeds never heed the panel, so wherever the panel stands its cells
 * stay the same but where it reaches them; only a focus keeps `clear` of
 * where it may stand. */
function diagram(w: number, h: number, { pitch, gutter, round, seed, drop = 0, bleed = null, silhouette = 'blob', focus = [], loose = 1 }: ClusterOptions, clear?: Point[], toward?: number, hold?: (x: number, y: number) => number) {
  const [rmin, rmax, alpha] = [pitch * 0.2, pitch * 1.3, 1.5]
  const sep = gutter * 0.4
  const foci = seat(focus, { w, h, gutter, sep, rmin, rmax, bleed, panel: clear })

  // The outline: a blob whose radius wobbles with the angle, and a lobe,
  // its tail. Bleeding off one side, its middle leans toward that edge and
  // its tail points back the other way, toward the words; given a focus,
  // halfway toward its regions' middle
  const shape = rng(seed * 7 + 3)
  const [a, b, c] = [shape() * 6.3, shape() * 6.3, shape() * 6.3]
  const lean = bleed === 'r' ? 0.14 : bleed === 'l' ? -0.14 : 0
  let [cx, cy] = [w * (0.5 + lean) + (shape() - 0.5) * w * 0.06, h / 2 + (shape() - 0.5) * h * 0.08]
  if (foci.length) {
    const mass = foci.reduce((s, d) => s + d.r * d.r, 0)
    cx = (cx + foci.reduce((s, d) => s + d.x * d.r * d.r, 0) / mass) / 2
    cy = (cy + foci.reduce((s, d) => s + d.y * d.r * d.r, 0) / mass) / 2
  }
  // bleeding, its middle stays near the box's, toward the words at most,
  // lest a subject near the edge it bleeds off leave the other side bare:
  // the outline already reaches past that edge, and the cells close round
  // each focus whatever the outline
  cx = bleed === 'r' ? Math.min(cx, w * HUB) : bleed === 'l' ? Math.max(cx, w * (1 - HUB)) : cx
  const tail = toward !== undefined ? toward + (shape() - 0.5) * 0.6 : bleed === 'r' ? Math.PI + (shape() - 0.5) * 1.4 : bleed === 'l' ? (shape() - 0.5) * 1.4 : shape() * 6.3
  const blob = (x: number, y: number) => {
    let u = (x - cx) / (w / 2)
    // toward the bleeding edge the outline reaches past it
    if ((bleed === 'r' && u > 0) || (bleed === 'l' && u < 0)) {
      u *= 0.5
    }
    const v = (y - cy) / (h / 2)
    const t = Math.atan2(v, u)
    const lobe = 0.55 * Math.max(0, Math.cos(t - tail)) ** 4
    const R = 0.86 * (1 + 0.18 * Math.sin(2 * t + a) + 0.11 * Math.sin(3 * t + b) + 0.06 * Math.sin(5 * t + c) + lobe)
    return Math.hypot(u, v) / Math.min(0.97 * (1 + lobe), R)
  }
  const shaped = silhouette === 'blob' ? blob : depthOf(silhouette, { w, h, pitch, seed, bleed, cx })
  // how far from the nearest focus disk, 0 on it and 1 a reach of the
  // focus beyond it, so the cells close round a focus however the
  // silhouette falls
  const away = (x: number, y: number) => foci.reduce((m, d) => Math.min(m, Math.max(0, Math.hypot(x - d.x, y - d.y) - d.r) / (pitch * NEAR)), Infinity)
  const held = hold ? (x: number, y: number) => Math.min(shaped(x, y), hold(x, y)) : shaped
  const outline = foci.length ? (x: number, y: number) => Math.min(held(x, y), away(x, y)) : held

  // The seeds: disks whose radii follow a power law, packed biggest first
  // at random spots without overlapping, over the box and a margin round
  // it, after the focus's own. How big a disk may be falls off from the
  // middle, so the big cells gather there and the rim and the tail break
  // into ever smaller ones; given a focus, it falls off from the focus
  // too, so the cells shrink away from it as well as toward the rim
  const rand = rng(seed)
  // the blob's outline is how far from its middle, so its falloff is
  // steepened to its rim; any other is how deep in it, and a cell grows
  // only as deep as it stands. Far from a focus the cap still lets the
  // smallest disks in, a little over the least a disk may be, so the
  // background fills with small cells however far the focus stands
  const steep = silhouette === 'blob' ? 3 : 1
  const rim = (x: number, y: number) => 1.05 - outline(x, y) ** steep * 0.85
  const size = foci.length ? (x: number, y: number) => Math.min(rim(x, y), FAR + (1 - FAR) * 0.68 * Math.exp(-(away(x, y) ** 2) * 3)) : rim
  const cap = (x: number, y: number) => rmax * Math.max(0.12, size(x, y)) ** 1.6
  const margin = rmax
  // enough disks to fill the box with small ones, at any pitch
  const count = Math.max(1400, Math.round((2.5 * (w + margin * 2) * (h + margin * 2)) / (Math.PI * rmin * rmin)))
  const radii = Array.from({ length: count }, () => Math.min(rmax, rmin * (1 - rand()) ** (-1 / alpha))).sort((p, q) => q - p)
  const disks: { x: number; y: number; r: number }[] = []
  // the disks bucketed by a square no two touching disks span more than
  const span = Math.max(rmax, ...foci.map((d) => d.r)) * 2 + sep
  const buckets = new Map<number, { x: number; y: number; r: number }[]>()
  const key = (i: number, j: number) => i * 4096 + j
  for (const d of foci) {
    disks.push(d)
    const k = key(Math.floor(d.x / span), Math.floor(d.y / span))
    buckets.set(k, [...(buckets.get(k) ?? []), d])
  }
  const free = (x: number, y: number, r: number) => {
    const [i, j] = [Math.floor(x / span), Math.floor(y / span)]
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        if (buckets.get(key(i + di, j + dj))?.some((d) => Math.hypot(d.x - x, d.y - y) < d.r + r + sep)) {
          return false
        }
      }
    }
    return true
  }
  for (const r of radii) {
    for (let tries = 0; tries < 50; tries++) {
      const x = -margin + rand() * (w + margin * 2)
      const y = -margin + rand() * (h + margin * 2)
      if (r > Math.max(rmin, cap(x, y))) {
        continue
      }
      if (free(x, y, r)) {
        const d = { x, y, r }
        disks.push(d)
        const k = key(Math.floor(x / span), Math.floor(y / span))
        buckets.set(k, [...(buckets.get(k) ?? []), d])
        break
      }
    }
  }

  const box: Point[] = [[-margin * 2, -margin * 2], [w + margin * 2, -margin * 2], [w + margin * 2, h + margin * 2], [-margin * 2, h + margin * 2]]
  // a seed's polygon cut by another's power bisector: where the two
  // weighted distances meet, nearer the lighter seed, less half the
  // gutter, one width throughout
  const bisect = (poly: Point[], s: Focus, t: Focus) => {
    const d = Math.hypot(t.x - s.x, t.y - s.y)
    const [nx, ny] = [(t.x - s.x) / d, (t.y - s.y) / d]
    const at = (d * d + s.r * s.r - t.r * t.r) / (2 * d) - gutter / 2
    return clipHalf(poly, s.x + nx * at, s.y + ny * at, nx, ny)
  }
  // a seed's cell: cut by `others`, and no further from its seed than a
  // reach of its disk, so a cell on the rim, with no neighbour beyond it,
  // rounds off instead of running out to a spike. A focus's is cut by the
  // box where it runs past it; any other is whole inside the box, but on
  // a bleeding side, and reads as a cell, or is none
  const cellOf = (s: Focus, focal: boolean, others: Focus[], cut = (poly: Point[]) => poly): Point[] | undefined => {
    let poly = box
    for (let j = 0; j < others.length && poly.length >= 3; j++) {
      const t = others[j]
      if (t !== s && Math.hypot(t.x - s.x, t.y - s.y) <= (s.r + t.r) * REACH * 2) {
        poly = bisect(poly, s, t)
      }
    }
    poly = poly.length >= 3 ? cut(poly) : poly
    for (let k = 0; k < REACH_SIDES && poly.length >= 3; k++) {
      const [nx, ny] = [Math.cos((k / REACH_SIDES) * Math.PI * 2), Math.sin((k / REACH_SIDES) * Math.PI * 2)]
      poly = clipHalf(poly, s.x + nx * s.r * REACH, s.y + ny * s.r * REACH, nx, ny)
    }
    if (focal) {
      for (const [px, py, nx, ny] of [[2, 0, -1, 0], [w - 2, 0, 1, 0], [0, 2, 0, -1], [0, h - 2, 0, 1]]) {
        if ((bleed !== 'l' || nx !== -1) && (bleed !== 'r' || nx !== 1)) {
          poly = clipHalf(poly, px, py, nx, ny)
        }
      }
      return poly.length >= 3 ? poly : undefined
    }
    const inside = poly.length >= 3 && poly.every(([x, y]) => (bleed === 'l' || x >= 2) && (bleed === 'r' || x <= w - 2) && y >= 2 && y <= h - 2)
    return inside && cellLike(poly) ? poly : undefined
  }
  const kept: number[] = []
  const paths: string[] = []
  disks.forEach((s, i) => {
    const poly = cellOf(s, i < foci.length, disks)
    if (!poly) {
      return
    }
    // inside the outline, or a loose cell past it, the smaller the likelier
    if (i >= foci.length) {
      const at = outline(s.x, s.y)
      const small = s.r < rmin * 1.6
      const stray = at >= 1 && at < (small ? 1.45 : 1.15) && rand() < (small ? 0.45 : 0.15) * loose
      if ((at >= 1 && !stray) || (at < 1 && at > 0.9 && rand() < drop)) {
        return
      }
    }
    kept.push(i)
    paths.push(roundedPath(poly, Math.min(round, 0.3 * s.r), f))
  })

  // The cells against a panel, a neighbour cell round `core`, its words
  // and their room, its sides outside the cluster `outer`'s. The seeds
  // within 1.3 pitches of the core go, or that reach it, and so do those
  // near it not kept, and the room they leave is packed with seeds
  // tangent to the core, as
  // large as fit, then any that fit near it, so the cells meet the panel
  // full grown, never thinning toward it. Each cell near it and the panel
  // share an edge: the line square to the way from the core's nearest
  // point to the seed, halfway across the room between the core and the
  // disk, each kept half a gutter off it, as two cells keep off their
  // bisector
  const against = (outer: Point[], core: Point[]) => {
    const near = rmax * 2.5
    const keptSet = new Set(kept)
    const staying = disks.flatMap((s, j) => {
      const d = reach(core, s.x, s.y).d
      return j < foci.length || (d >= Math.max(pitch * 1.3, s.r + sep) && (keptSet.has(j) || d > near)) ? [j] : []
    })
    const stay = staying.map((j) => disks[j])
    const added: Focus[] = []
    const fill = rng(seed * 17 + 11)
    const room = (x: number, y: number, r: number) =>
      x - r * 1.2 >= 2 &&
      x + r * 1.2 <= w - 2 &&
      y - r * 1.2 >= 2 &&
      y + r * 1.2 <= h - 2 &&
      reach(core, x, y).d >= r + sep - 0.01 &&
      [...stay, ...added].every((t) => Math.hypot(t.x - x, t.y - y) >= t.r + r + sep)
    // tangent to the core, round its perimeter, the largest that fits
    const perimeter = core.map((p, k) => Math.hypot(core[(k + 1) % core.length][0] - p[0], core[(k + 1) % core.length][1] - p[1]))
    const total = perimeter.reduce((s, l) => s + l, 0)
    const top = Math.max(rmin, rmax * FAR ** 1.6 * 1.5)
    for (let u = fill() * rmin; u < total; u += rmin * 0.5) {
      let [k, rest] = [0, u]
      while (rest > perimeter[k]) {
        rest -= perimeter[k]
        k++
      }
      const [a, b] = [core[k], core[(k + 1) % core.length]]
      const t = rest / perimeter[k]
      const [qx, qy] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      // outward, the polygon winding clockwise
      const [ex, ey] = [(b[0] - a[0]) / perimeter[k], (b[1] - a[1]) / perimeter[k]]
      const [nx, ny] = [ey, -ex]
      for (let r = top * (0.75 + fill() * 0.25); r >= rmin; r *= 0.85) {
        const [x, y] = [qx + nx * (r + sep), qy + ny * (r + sep)]
        if (room(x, y, r)) {
          added.push({ x, y, r })
          break
        }
      }
    }
    // then any that fit in the room near it
    for (let tries = 0; tries < 600; tries++) {
      const r = rmin + fill() * (top - rmin)
      const k = Math.floor(fill() * core.length)
      const [a, b] = [core[k], core[(k + 1) % core.length]]
      const t = fill()
      const out = r + sep + fill() * near
      const [ex, ey] = [b[0] - a[0], b[1] - a[1]]
      const l = Math.hypot(ex, ey)
      const [x, y] = [a[0] + ex * t + (ey / l) * out, a[1] + ey * t - (ex / l) * out]
      if (room(x, y, r)) {
        added.push({ x, y, r })
      }
    }
    const all = [...stay, ...added]
    // a seed's shared edge with the panel: a point on it and its normal
    // toward the seed
    const edge = (s: Focus) => {
      const { d, q } = reach(core, s.x, s.y)
      const [nx, ny] = [(s.x - q[0]) / d, (s.y - q[1]) / d]
      const t = Math.max(0, d - s.r) / 2
      return { x: q[0] + nx * t, y: q[1] + ny * t, nx, ny }
    }
    const cells: { poly: Point[]; round: number }[] = []
    let panel = outer
    all.forEach((s, j) => {
      const focal = j < foci.length
      if (!focal && j < stay.length && !keptSet.has(staying[j])) {
        return
      }
      const e = edge(s)
      const poly = cellOf(s, focal, all, (p) => clipHalf(p, e.x + e.nx * (gutter / 2), e.y + e.ny * (gutter / 2), -e.nx, -e.ny))
      if (!poly) {
        return
      }
      cells.push({ poly, round: Math.min(round, 0.3 * s.r) })
      // a cell that reaches its edge cuts the panel by it
      if (Math.min(...poly.map(([x, y]) => (x - e.x) * e.nx + (y - e.y) * e.ny)) <= gutter / 2 + 1 && panel.length >= 3) {
        panel = clipHalf(panel, e.x - e.nx * (gutter / 2), e.y - e.ny * (gutter / 2), e.nx, e.ny)
      }
    })
    return { cells, panel }
  }
  return { cells: paths, against }
}

/** How far from a focus, in pitches, the cells have shrunk to the rest. */
const NEAR = 2.5
/** How large a focus's disk grows, in the largest disk's radii, and how
 * large two regions merged into one may be. */
const SEAT = 1
const MERGE = 1.5

/** A focus's seeds: a disk on each region, wider than it by a gutter so
 * no gutter reaches it, and grown toward the largest disk's size while
 * it leaves its neighbours room. Disks apart keep their regions inside
 * their own power cells, so two regions become one, the circle round
 * both, where that fits a largest disk, or where they stand too close
 * for the smallest cell and its gutters between them, which would split
 * one subject, unless that grows too large. A region running off an edge the cluster does not bleed past comes in off it,
 * and its disk with it, so its cell is round, not cut by the box; a
 * region whose middle lies outside the box is left out. A disk reaching
 * a panel shrinks clear of it, and is left out where too little is left
 * of it for a large cell. */
function seat(focus: Focus[], { w, h, gutter, sep, rmin, rmax, bleed, panel }: { w: number; h: number; gutter: number; sep: number; rmin: number; rmax: number; bleed: 'l' | 'r' | null; panel?: Point[] }) {
  let regions = focus.filter((f) => f.x >= 0 && f.x <= w && f.y >= 0 && f.y <= h && f.r > 0).map((f) => ({ ...f }))
  for (let merged = true; merged; ) {
    merged = false
    let best: [number, number, Focus] | undefined
    let gap = Infinity
    regions.forEach((p, i) => {
      regions.forEach((q, j) => {
        const g = Math.hypot(p.x - q.x, p.y - q.y) - p.r - q.r
        if (j <= i || g >= gap) {
          return
        }
        const round = enclose(p, q)
        if (round.r + gutter <= rmax * SEAT || (g < rmin * 2 + gutter * 2 + sep && round.r <= rmax * MERGE)) {
          best = [i, j, round]
          gap = g
        }
      })
    })
    if (best) {
      const [i, j, round] = best
      regions = [...regions.filter((_, k) => k !== i && k !== j), round]
      merged = true
    }
  }
  // a region running off an edge the cluster does not bleed past comes in
  // off it, so its cell is round and the edge trims the picture's margin,
  // never the cell: better a sliver of a face lost than a cell cut flat
  regions = regions.map((p) => {
    const r = Math.max(1, Math.min(p.r, w / 2 - gutter - 2, h / 2 - gutter - 2))
    const lo = r + gutter + 2
    const x = Math.min(bleed === 'r' ? Infinity : w - lo, Math.max(bleed === 'l' ? -Infinity : lo, p.x))
    return { x, y: Math.min(h - lo, Math.max(lo, p.y)), r }
  })
  const floor = regions.map((p) => p.r + gutter)
  const disks = regions.map((p, i) => ({ x: p.x, y: p.y, r: Math.max(floor[i], rmax * SEAT) }))
  // a disk off the edges, moved no further from its region's middle than
  // its room above its floor, so the region stays a gutter inside it
  const shift = () => {
    disks.forEach((d, i) => {
      const { x, y } = regions[i]
      const within = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)))
      const [tx, ty] = [within(x, bleed === 'l' ? -Infinity : d.r + 2, bleed === 'r' ? Infinity : w - d.r - 2), within(y, d.r + 2, h - d.r - 2)]
      const [dx, dy] = [tx - x, ty - y]
      const k = Math.min(1, (d.r - floor[i]) / (Math.hypot(dx, dy) || 1))
      d.x = x + dx * k
      d.y = y + dy * k
    })
  }
  // two disks that overlap give up what they have above their floors, each
  // in proportion to what it has
  for (let round = 0; round < 20; round++) {
    shift()
    let moved = false
    disks.forEach((p, i) => {
      disks.forEach((q, j) => {
        const excess = p.r + q.r + sep - Math.hypot(p.x - q.x, p.y - q.y)
        if (j <= i || excess <= 1e-6) {
          return
        }
        const [si, sj] = [p.r - floor[i], q.r - floor[j]]
        if (si + sj <= 1e-6) {
          return
        }
        const cut = Math.min(excess, si + sj)
        p.r -= (cut * si) / (si + sj)
        q.r -= (cut * sj) / (si + sj)
        moved = true
      })
    })
    if (!moved) {
      break
    }
  }
  // however the rounds ended, no region strays out of its disk
  disks.forEach((d, i) => {
    const { x, y } = regions[i]
    const k = Math.min(1, (d.r - floor[i]) / (Math.hypot(d.x - x, d.y - y) || 1))
    d.x = x + (d.x - x) * k
    d.y = y + (d.y - y) * k
  })
  if (!panel) {
    return disks
  }
  // a disk reaching the panel moves away from it, its middle kept in its
  // region, to where it has the most room, and gives up what still
  // reaches the panel, below its floor if it must: the panel hides a rim
  // of the region rather than the cell lose it. One left smaller than a
  // large cell is left to the small ones
  // a cell runs past its disk where no neighbour cuts it, so it keeps
  // three gutters' room more from the box's edges, lest they cut it
  const edge = gutter * 3
  const room = (x: number, y: number) => Math.min(reach(panel, x, y).d - sep, x - edge, w - edge - x, y - edge, h - edge - y)
  return disks.flatMap((d, i) => {
    if (room(d.x, d.y) >= d.r) {
      return [d]
    }
    const { q } = reach(panel, d.x, d.y)
    const l = Math.hypot(d.x - q[0], d.y - q[1]) || 1
    const [nx, ny] = [(d.x - q[0]) / l, (d.y - q[1]) / l]
    let best = { ...d, r: Math.min(d.r, room(d.x, d.y)) }
    for (let k = 1; k <= 12; k++) {
      const t = (regions[i].r * k) / 12
      const [x, y] = [d.x + nx * t, d.y + ny * t]
      const r = Math.min(d.r, room(x, y))
      if (r > best.r) {
        best = { x, y, r }
      }
    }
    return best.r >= rmax * 0.6 ? [best] : []
  })
}

/** The smallest circle round two. */
function enclose(p: Focus, q: Focus): Focus {
  const d = Math.hypot(q.x - p.x, q.y - p.y)
  if (d + q.r <= p.r) {
    return { ...p }
  }
  if (d + p.r <= q.r) {
    return { ...q }
  }
  const r = (d + p.r + q.r) / 2
  const t = (r - p.r) / d
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, r }
}

/** A silhouette as the cluster reads it: 0 deep inside, 1 at its edge
 * and more past it. An organic shape is fitted to the box round its
 * middle, or the blob's when it bleeds, so it runs off that edge; its
 * cells and a field's are full grown DEPTH pitches in, or at a field's
 * own depth. */
function depthOf(silhouette: Exclude<Silhouette, 'blob'>, { w, h, pitch, seed, bleed, cx }: { w: number; h: number; pitch: number; seed: number; bleed: 'l' | 'r' | null; cx: number }) {
  if (typeof silhouette === 'object' && 'field' in silhouette) {
    const { field, depth = pitch * DEPTH } = silhouette
    return (x: number, y: number) => Math.max(0, 1 + field(x, y) / depth)
  }
  const [kind, limbs] = typeof silhouette === 'string' ? [silhouette, undefined] : [silhouette.kind, silhouette.limbs]
  const sdf = organic(kind, seed, limbs)
  // fitted to the box, stretched a little wider at most, round the box's
  // middle, or the blob's when it leans toward a bleeding edge
  const [x0, y0, x1, y1] = bounds(sdf)
  let sy = (h * 0.96) / (y1 - y0)
  const sx = Math.min((w * 0.96) / (x1 - x0), sy * 1.25)
  sy = Math.min(sy, sx)
  const [mx, my] = [bleed ? cx : w / 2, h / 2]
  const [ux, uy] = [(x0 + x1) / 2, (y0 + y1) / 2]
  const depth = (pitch * DEPTH) / sy
  return (x: number, y: number) => Math.max(0, 1 + sdf([(x - mx) / sx + ux, (y - my) / sy + uy]) / depth)
}

/** How deep in a silhouette its cells reach their full size, in pitches:
 * a cell grows only as deep as it stands, so a thin limb holds small ones. */
const DEPTH = 2

/** An organic shape's bounds, sampled. */
function bounds(sdf: (p: [number, number]) => number) {
  const b = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i <= 80; i++) {
    for (let j = 0; j <= 80; j++) {
      const [u, v] = [-2.5 + (i / 80) * 5, -2.5 + (j / 80) * 5]
      if (sdf([u, v]) < 0) {
        b[0] = Math.min(b[0], u)
        b[1] = Math.min(b[1], v)
        b[2] = Math.max(b[2], u)
        b[3] = Math.max(b[3], v)
      }
    }
  }
  return b
}

/** Whether a polygon reads as a cell: round enough for its size, its area
 * against its perimeter, and no corner sharper than 50°, never a spike. */
function cellLike(poly: Point[]) {
  let area = 0
  let perim = 0
  poly.forEach((p, k) => {
    const q = poly[(k + 1) % poly.length]
    area += p[0] * q[1] - q[0] * p[1]
    perim += Math.hypot(q[0] - p[0], q[1] - p[1])
  })
  if ((4 * Math.PI * Math.abs(area / 2)) / (perim * perim) < 0.62) {
    return false
  }
  return !poly.some((p, k) => {
    const q = poly[(k - 1 + poly.length) % poly.length]
    const r = poly[(k + 1) % poly.length]
    const [ax, ay, bx, by] = [q[0] - p[0], q[1] - p[1], r[0] - p[0], r[1] - p[1]]
    const [la, lb] = [Math.hypot(ax, ay), Math.hypot(bx, by)]
    if (la < 1 || lb < 1) {
      return false
    }
    return Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)))) < (50 * Math.PI) / 180
  })
}

/** A lone cell, as the mark draws one, in a 100 square: a marker's path. */
export function cell(seed: number): string {
  const rand = rng(seed)
  const k = 5 + Math.floor(rand() * 2)
  const pts: Point[] = Array.from({ length: k }, (_, i) => {
    const a = (i / k) * Math.PI * 2 + rand() * 0.6
    const r = 36 + rand() * 12
    return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r]
  })
  return roundedPath(pts, 10, f)
}
