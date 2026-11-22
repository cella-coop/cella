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
  return diagram(w, h, options).map(({ poly, round }) => roundedPath(poly, round, f))
}

/** A rectangle of a box, its corner and its size, in the box's units. */
export type Rect = { x: number; y: number; w: number; h: number }

/** An avatar's layout: a picture's cluster and, laid over its foot
 * corner, a panel round its words. */
export type AvatarOptions = Omit<ClusterOptions, 'bleed' | 'silhouette'> & {
  /** The words' size; the panel stands round them. */
  words: { w: number; h: number }
  /** The room between the words and the panel's sides, a third of a
   * pitch unless given. */
  pad?: number
  /** How much of the panel's width lies over the cluster's bounds, as
   * much as of its height unless given; as much of its height does as
   * makes the two overlap by OVERLAP of the panel's bounds. */
  tuck?: number
}

/** An avatar: its cells and its panel as SVG paths, where its words
 * stand, the bounds of its cluster as made and of its panel, and the box
 * round both. */
export type Avatar = { cells: string[]; panel: string; words: Rect; cluster: Rect; plate: Rect; box: Rect }

/** How much of a panel's bounds an avatar's cluster's overlap: about a
 * third, 0.6 of its width by 0.6 of its height. */
export const OVERLAP = 0.36

/** What of a cut cell is too little to keep: less than SLIVER of a small
 * cell, or thinner than THIN gutters, twice its area over its perimeter;
 * and a corner sharper than SHARP degrees is cut back BLUNT gutters along
 * its sides, never a spike. */
const SLIVER = 0.25
const THIN = 1.5
const SHARP = 60
const BLUNT = 2

/** An avatar's cells and its panel, the panel always at the cluster's
 * foot right: a page that wants it at the foot left mirrors the paths,
 * never the picture. The cluster is the brand's own in the box w by h,
 * its lobed blob and its focus seated as any cluster's, blind to the
 * panel. The panel is one convex cell of its own round the words, `pad`
 * clear of them, level top and foot, every corner obtuse (`around`). It
 * is laid over the cluster by their bounds, `tuck` of its width and
 * OVERLAP over `tuck` of its height over the cluster's foot right corner,
 * so the two overlap by OVERLAP of the panel's bounds: two squares
 * corner to corner, 0.6 of each side over the other unless `tuck` is
 * given. Then every cell is cut a
 * gutter clear of the panel, as the cells keep a gutter from each other:
 * a cell the panel's corner reaches into is bitten round it, what is left
 * too small or too thin is left out, a corner the cut leaves sharp is
 * blunted, and each is rounded as its cell was. */
export function avatar(w: number, h: number, options: AvatarOptions): Avatar {
  const { words, pad = options.pitch / 3, tuck = Math.sqrt(OVERLAP), pitch, gutter, round, seed } = options
  const made = diagram(w, h, { ...options, silhouette: 'blob' })
  const cluster = extent(made)
  const own = around(words, pad, pitch, seed)
  const ob = extent([{ poly: own, round }])
  const [x, y] = [cluster.x + cluster.w - ob.w * tuck - ob.x, cluster.y + cluster.h - (ob.h * OVERLAP) / tuck - ob.y]
  const panel = own.map(([px, py]): Point => [px + x, py + y])
  const plate = { ...ob, x: ob.x + x, y: ob.y + y }
  const clear = grown(panel, gutter)
  const least = SLIVER * Math.PI * (pitch * 0.25) ** 2
  const cells = made.flatMap(({ poly, round: r }) =>
    subtract(poly, clear).flatMap((piece) => {
      const kept = tidy(piece, least, gutter * THIN, gutter * BLUNT)
      return kept ? [roundedPath(kept, r, f)] : []
    }),
  )
  const [x0, y0] = [Math.min(cluster.x, plate.x), Math.min(cluster.y, plate.y)]
  const [x1, y1] = [Math.max(cluster.x + cluster.w, plate.x + plate.w), Math.max(cluster.y + cluster.h, plate.y + plate.h)]
  return {
    cells,
    panel: roundedPath(panel, round, f),
    words: { x, y, ...words },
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

/** A panel's least corner, in degrees, and its least side, in pitches. */
const OBTUSE = 105
const SIDE = 0.45

/** A panel round its words: one convex cell `pad` clear of them, a
 * little more above and as much below, its top and its foot level, so
 * the words never read crooked. Each end is a side tilted off upright
 * with a chamfer at either corner, or two sides meeting at a shallow
 * point, so the panel has six sides, seven or eight, lopsided as a cell
 * is, never mirrored, every corner at least OBTUSE and every side at
 * least SIDE pitches. A draft that misses any of these is drawn again
 * from the seed's next numbers; none holding is a fault, so no panel is
 * ever drawn crooked or with a sharper corner. */
function around(words: { w: number; h: number }, pad: number, pitch: number, seed: number): Point[] {
  const rand = rng(seed * 13 + 5)
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo)
  const corners: Point[] = [[0, 0], [words.w, 0], [words.w, words.h], [0, words.h]]
  // a side by its outward normal's angle, 0 facing right and 90 down, and
  // how far it stands clear of the words
  const normal = (deg: number): Point => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
  const support = ([nx, ny]: Point) => Math.max(...corners.map(([x, y]) => x * nx + y * ny))
  const cut = (poly: Point[], [nx, ny]: Point, at: number) => (poly.length >= 3 ? clipHalf(poly, nx * at, ny * at, nx, ny) : poly)
  const far = words.w + words.h + pitch * 4
  for (let tries = 0; tries < 64; tries++) {
    let poly: Point[] = [[-far, -far], [far, -far], [far, far], [-far, far]]
    const tilt = (lo: number, hi: number) => (rand() < 0.5 ? -1 : 1) * between(lo, hi)
    // the top and the foot level, the same room above the words as below,
    // lest the words read crooked
    const level = [270, 90]
    const room = pad * between(1.05, 1.2)
    poly = cut(cut(poly, [0, -1], room), [0, 1], words.h + room)
    // the right end, then the left: flat, or a shallow point
    const ends = [0, 180].map((deg) => ({ deg: deg + tilt(1.5, 4), flat: rand() < 2 / 3 }))
    for (const { deg, flat } of ends) {
      for (const n of flat ? [normal(deg)] : [normal(deg + between(20, 26)), normal(deg - between(20, 26))]) {
        poly = cut(poly, n, support(n) + pad * between(1, 1.15))
      }
    }
    // a flat end's corners chamfered half a pitch or more along, and never
    // nearer the words' corner than most of `pad`
    for (const { deg, flat } of ends) {
      if (!flat) {
        continue
      }
      for (const side of level) {
        const mid = deg + ((((side - deg + 540) % 360) - 180) / 2)
        const n = normal(mid + between(-10, 10))
        const k = poly.reduce((best, p, i) => (p[0] * n[0] + p[1] * n[1] > poly[best][0] * n[0] + poly[best][1] * n[1] ? i : best), 0)
        const q = poly[k]
        const unit = (p: Point): Point => {
          const l = Math.hypot(p[0] - q[0], p[1] - q[1])
          return [(p[0] - q[0]) / l, (p[1] - q[1]) / l]
        }
        const [e1, e2] = [unit(poly[(k + poly.length - 1) % poly.length]), unit(poly[(k + 1) % poly.length])]
        const [d1, d2] = [e1[0] * n[0] + e1[1] * n[1], e2[0] * n[0] + e2[1] * n[1]]
        const depth = (pitch * between(0.5, 0.7)) / Math.hypot(e1[0] / d1 - e2[0] / d2, e1[1] / d1 - e2[1] / d2)
        poly = cut(poly, n, Math.max(q[0] * n[0] + q[1] * n[1] - depth, support(n) + pad * 0.6))
      }
    }
    const sides = 2 + ends.reduce((s, e) => s + (e.flat ? 3 : 2), 0)
    if (poly.length === sides && corner(poly) >= OBTUSE && shortest(poly) >= pitch * SIDE && levelled(poly)) {
      return poly
    }
  }
  throw new Error(`no panel round words ${words.w} by ${words.h} has every corner ${OBTUSE}° or more`)
}

/** Whether a polygon's top and foot are each one level side: two corners
 * at its least height and two at its most. */
function levelled(poly: Point[]): boolean {
  const ys = poly.map(([, y]) => y)
  const [top, foot] = [Math.min(...ys), Math.max(...ys)]
  return ys.filter((y) => y - top < 1e-6).length === 2 && ys.filter((y) => foot - y < 1e-6).length === 2
}

/** A polygon's sharpest corner, in degrees, a reflex one read as its
 * inside's. */
function corner(poly: Point[]): number {
  return Math.min(...poly.map((p, k) => angle(poly[(k - 1 + poly.length) % poly.length], p, poly[(k + 1) % poly.length])))
}

/** The corner at p between a and c, in degrees, its inside where the
 * polygon winds as the box does. */
function angle(a: Point, p: Point, c: Point): number {
  const [ax, ay, cx, cy] = [a[0] - p[0], a[1] - p[1], c[0] - p[0], c[1] - p[1]]
  const deg = (Math.acos(Math.max(-1, Math.min(1, (ax * cx + ay * cy) / (Math.hypot(ax, ay) * Math.hypot(cx, cy))))) * 180) / Math.PI
  // a corner whose sides turn back on the inside is reflex
  return (p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0]) < 0 ? 360 - deg : deg
}

const shortest = (poly: Point[]) => Math.min(...poly.map((p, k) => Math.hypot(poly[(k + 1) % poly.length][0] - p[0], poly[(k + 1) % poly.length][1] - p[1])))

/** A convex polygon grown by d, each side moved d out and the corners
 * mitred. Polygons here wind as the box does: as y runs down, each side's
 * inside lies on its right, its outward normal (ey, -ex). */
function grown(poly: Point[], d: number): Point[] {
  const far = 1e6
  let out: Point[] = [[-far, -far], [far, -far], [far, far], [-far, far]]
  poly.forEach((a, k) => {
    const b = poly[(k + 1) % poly.length]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [nx, ny] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
    out = clipHalf(out, a[0] + nx * d, a[1] + ny * d, nx, ny)
  })
  return out
}

/** A convex polygon less a convex one: each piece of `a` outside `b`, one
 * polygon apiece, bitten where a corner of `b` reaches into it. The
 * boundaries are walked from where `a` leaves `b`, along `a` to where it
 * enters `b` again, then back along `b` to where `a` leaves it. */
function subtract(a: Point[], b: Point[]): Point[][] {
  const cross = (p: Point, q: Point, x: Point) => (q[0] - p[0]) * (x[1] - p[1]) - (q[1] - p[1]) * (x[0] - p[0])
  type Node = { p: Point; x?: number }
  const enters: boolean[] = []
  const alongA = a.map((): { t: number; node: Node }[] => [])
  const alongB = b.map((): { t: number; node: Node }[] => [])
  a.forEach((p, i) => {
    const q = a[(i + 1) % a.length]
    b.forEach((r, j) => {
      const s = b[(j + 1) % b.length]
      const [ex, ey, fx, fy, wx, wy] = [q[0] - p[0], q[1] - p[1], s[0] - r[0], s[1] - r[1], r[0] - p[0], r[1] - p[1]]
      const d = ex * fy - ey * fx
      if (Math.abs(d) < 1e-9) {
        return
      }
      const [t, u] = [(wx * fy - wy * fx) / d, (wx * ey - wy * ex) / d]
      if (t < 0 || t >= 1 || u < 0 || u >= 1) {
        return
      }
      const node = { p: [p[0] + ex * t, p[1] + ey * t] as Point, x: enters.length }
      // into b where a crosses to the inside of b's side
      enters.push(cross(r, s, q) > cross(r, s, p))
      alongA[i].push({ t, node })
      alongB[j].push({ t: u, node })
    })
  })
  if (!enters.length) {
    // wholly inside b, or clear of it: b, larger than any cell, never
    // lies inside one
    return a.every((p) => b.every((r, j) => cross(r, b[(j + 1) % b.length], p) > 0)) ? [] : [a]
  }
  const list = (poly: Point[], along: { t: number; node: Node }[][]) => poly.flatMap((p, i): Node[] => [{ p }, ...along[i].sort((m, n) => m.t - n.t).map((c) => c.node)])
  const [la, lb] = [list(a, alongA), list(b, alongB)]
  const out: Point[][] = []
  const done = new Set<number>()
  for (let start = 0; start < enters.length; start++) {
    if (enters[start] || done.has(start)) {
      continue
    }
    const piece: Point[] = []
    let id = start
    do {
      done.add(id)
      let k = la.findIndex((n) => n.x === id)
      do {
        piece.push(la[k].p)
        k = (k + 1) % la.length
      } while (la[k].x === undefined)
      const entry = la[k].x as number
      // a crossing grazing a corner breaks the walk: a's pieces past each
      // side of b in turn, convex, stand in
      if (!enters[entry]) {
        return b.flatMap((_, j) => {
          let piece = a
          b.forEach((s, i) => {
            const t = b[(i + 1) % b.length]
            const l = Math.hypot(t[0] - s[0], t[1] - s[1])
            const [nx, ny] = [(t[1] - s[1]) / l, -(t[0] - s[0]) / l]
            piece = i > j || piece.length < 3 ? piece : clipHalf(piece, s[0], s[1], i < j ? nx : -nx, i < j ? ny : -ny)
          })
          return piece.length >= 3 ? [piece] : []
        })
      }
      done.add(entry)
      k = lb.findIndex((n) => n.x === entry)
      do {
        piece.push(lb[k].p)
        k = (k - 1 + lb.length) % lb.length
      } while (lb[k].x === undefined)
      id = lb[k].x as number
    } while (id !== start && !done.has(id) && piece.length < la.length + lb.length)
    out.push(piece)
  }
  return out
}

/** A cut cell's piece as a cell: none where it is less than `least` or
 * thinner than `thin`, and each corner sharper than SHARP cut back
 * `blunt` along its sides. */
function tidy(poly: Point[], least: number, thin: number, blunt: number): Point[] | undefined {
  const p = poly.filter((q, k) => Math.hypot(q[0] - poly[(k + 1) % poly.length][0], q[1] - poly[(k + 1) % poly.length][1]) > 0.5)
  if (p.length < 3) {
    return undefined
  }
  let [area, perim] = [0, 0]
  p.forEach((q, k) => {
    const r = p[(k + 1) % p.length]
    area += (q[0] * r[1] - r[0] * q[1]) / 2
    perim += Math.hypot(r[0] - q[0], r[1] - q[1])
  })
  if (area < least || (2 * area) / perim < thin) {
    return undefined
  }
  return p.flatMap((q, k): Point[] => {
    const [a, c] = [p[(k - 1 + p.length) % p.length], p[(k + 1) % p.length]]
    if (angle(a, q, c) >= SHARP) {
      return [q]
    }
    const [la, lc] = [Math.hypot(a[0] - q[0], a[1] - q[1]), Math.hypot(c[0] - q[0], c[1] - q[1])]
    const l = Math.min(blunt, la * 0.45, lc * 0.45)
    return [[q[0] + ((a[0] - q[0]) / la) * l, q[1] + ((a[1] - q[1]) / la) * l], [q[0] + ((c[0] - q[0]) / lc) * l, q[1] + ((c[1] - q[1]) / lc) * l]]
  })
}

/** A cluster's cells, each its polygon and its rounding. */
function diagram(w: number, h: number, { pitch, gutter, round, seed, drop = 0, bleed = null, silhouette = 'blob', focus = [], loose = 1 }: ClusterOptions): { poly: Point[]; round: number }[] {
  const [rmin, rmax, alpha] = [pitch * 0.2, pitch * 1.3, 1.5]
  const sep = gutter * 0.4
  const foci = seat(focus, { w, h, gutter, sep, rmin, rmax, bleed })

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
  const tail = bleed === 'r' ? Math.PI + (shape() - 0.5) * 1.4 : bleed === 'l' ? (shape() - 0.5) * 1.4 : shape() * 6.3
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
  const outline = foci.length ? (x: number, y: number) => Math.min(shaped(x, y), away(x, y)) : shaped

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
  // a seed's cell: cut by every other near enough, and no further from its
  // seed than a reach of its disk, so a cell on the rim, with no
  // neighbour beyond it, rounds off instead of running out to a spike. A
  // focus's is cut by the box where it runs past it; any other is whole
  // inside the box, but on a bleeding side, and reads as a cell, or is
  // none
  const cellOf = (s: Focus, focal: boolean): Point[] | undefined => {
    let poly = box
    for (let j = 0; j < disks.length && poly.length >= 3; j++) {
      const t = disks[j]
      if (t !== s && Math.hypot(t.x - s.x, t.y - s.y) <= (s.r + t.r) * REACH * 2) {
        poly = bisect(poly, s, t)
      }
    }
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
  const cells: { poly: Point[]; round: number }[] = []
  disks.forEach((s, i) => {
    const poly = cellOf(s, i < foci.length)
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
    cells.push({ poly, round: Math.min(round, 0.3 * s.r) })
  })
  return cells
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
 * region whose middle lies outside the box is left out. */
function seat(focus: Focus[], { w, h, gutter, sep, rmin, rmax, bleed }: { w: number; h: number; gutter: number; sep: number; rmin: number; rmax: number; bleed: 'l' | 'r' | null }) {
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
  return disks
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
