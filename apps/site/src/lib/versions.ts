// A post's versions (index.md, a post's versions): the commits from its
// publication on, each its file as that commit held it (lib/history.ts).
// The newest is the post itself; each older one is written, as it was,
// into the ignored `.astro/versions/<post>/<stamp>.mdx` for the
// `versions` collection to read through Astro's own `glob`
// (content.config.ts), so it renders
// as the post does, its sections placed by lib/sections.ts. A stamp and a
// time are Paris's, CET or CEST, so every build names a version alike.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { blob, history, type Version } from './history.ts'

export const ZONE = 'Europe/Paris'
export const VERSIONS = '.astro/versions'
const BLOG = 'src/content/blog'

const fields = (d: Date, options: Intl.DateTimeFormatOptions) =>
  Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, ...options }).formatToParts(d).map((p) => [p.type, p.value]))

/** A version as its post's history lists it: its commit, the stamp its
 * address carries and where it is read. */
export type Stamped = Version & { stamp: string; href: string }

/** A moment's stamp: its day and minute in Paris, `2026-11-20-2019`. */
export function stampOf(at: Date) {
  const f = fields(at, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return `${f.year}-${f.month}-${f.day}-${f.hour}${f.minute}`
}

/** A post's versions, oldest first, each stamped by its minute and
 * numbered on where an earlier one took it, so a stamp never changes once
 * given; the newest is read at the post's own address. */
export function stamped(post: string, versions: Version[]): Stamped[] {
  const taken = new Map<string, number>()
  return versions.map((v, i) => {
    const base = stampOf(v.at)
    const n = (taken.get(base) ?? 0) + 1
    taken.set(base, n)
    const stamp = n > 1 ? `${base}-${n}` : base
    const href = i === versions.length - 1 ? `/blog/${post}/` : `/blog/${post}/${stamp}/`
    return { ...v, stamp, href }
  })
}

/** A version's day, `20 Nov 2026`, its clock, `20:19`, and its zone,
 * `CET`, in Paris. */
export const day = (at: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, day: 'numeric', month: 'short', year: 'numeric' }).format(at)
export const clock = (at: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
export const zone = (at: Date) => fields(at, { timeZoneName: 'short' }).timeZoneName

/** Every post's versions, by its name; none where git cannot read its
 * history, as the dating of the post (lib/history.ts) then refuses the
 * build itself. */
export function all(root = process.cwd()) {
  const dir = join(root, BLOG)
  const names = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.mdx')).map((f) => f.slice(0, -4)) : []
  return new Map(
    names.map((name) => {
      try {
        return [name, stamped(name, history(`${BLOG}/${name}.mdx`, root).versions)]
      } catch {
        return [name, []]
      }
    }),
  )
}

/** Writes each post's older versions where the collection reads them,
 * rewriting only what changed and removing what no post holds now. */
export function write(root = process.cwd()) {
  const out = join(root, VERSIONS)
  const wanted = new Map<string, Version>()
  for (const [name, versions] of all(root)) {
    for (const v of versions.slice(0, -1)) {
      wanted.set(join(out, name, `${v.stamp}.mdx`), v)
    }
  }
  const present = existsSync(out) ? readdirSync(out, { recursive: true, encoding: 'utf8' }).map((f) => join(out, f)).filter((f) => f.endsWith('.mdx')) : []
  for (const f of present) {
    if (!wanted.has(f)) {
      rmSync(f)
    }
  }
  mkdirSync(out, { recursive: true })
  for (const [file, v] of wanted) {
    const text = blob(v, root)
    if (!existsSync(file) || readFileSync(file, 'utf8') !== text) {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, text)
    }
  }
}
