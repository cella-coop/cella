// The updated check (conventions.md, "Docs"): a change whose
// commits since main change a slice's code, and whose slice's index.md
// says an `updated` older than the day of that change, is refused, named
// by the slice, its doc and the day to write. A slice is a feat, a graft or
// a plugin, `apps/<app>/[core/]{feats,grafts,plugins}/<name>`, nested ones
// as `<parent>/feats/<child>`, the deepest holding the file; its code is
// every file in it but a markdown doc, its tests under `_tests/` and
// `_e2e/`, and what the registry writes there (tools/registry.mjs, BUILT).
// A commit's day is its author's date, which a rebase and the merge
// queue's trial keep, so a version gated green stays so; a change not yet
// committed, tracked or not yet added, is today's. A commit carrying the
// trailer `Behavior: unchanged` says it changes no behavior, a rename or a
// comment, and is passed over; that one spelling and value alone, so a
// commit carrying `Behaviour: none` is judged as any other. Main is the
// forge's, origin/main, where the checkout has it, else the local main
// (tools/site-text-check.mjs); on main itself there is nothing since it,
// and the check passes.
//
//   node tools/updated.mjs <repo root>

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { base } from './site-text-check.mjs'

// The trailer of a commit that changes no behavior, and its one value
export const TRAILER = 'Behavior'
export const UNCHANGED = 'unchanged'
// What the registry writes into a slice, not code anyone edits
const WRITTEN = new Set(['apps/org/core/feats/circle/built.json'])
const SLICE = /^apps\/[^/]+\/(?:core\/)?(?:(?:feats|grafts|plugins)\/[^/]+\/)+/

const git = (root, args) => {
  const out = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' })
  if (out.status !== 0) throw new Error(`git ${args.join(' ')}: ${out.stderr.trim()}`)
  return out.stdout
}

/** The slice a path's code belongs to, its folder, or undefined where the
 * path is no slice's code. */
export function sliceOf(path) {
  const m = path.match(SLICE)
  if (!m || WRITTEN.has(path) || path.endsWith('.md')) return undefined
  const rest = path.slice(m[0].length)
  if (/(^|\/)_(tests|e2e)\//.test(rest)) return undefined
  return m[0].slice(0, -1)
}

/** A doc's `updated`, `YYYY-MM-DD`, from its frontmatter, or null. */
export function updatedOf(text) {
  const front = text.match(/^\+\+\+\n([\s\S]*?)\n\+\+\+/)
  return front?.[1].match(/^updated\s*=\s*"?(\d{4}-\d{2}-\d{2})"?\s*$/m)?.[1] ?? null
}

const today = () => {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Each change since `from`, `{ sha, day, quiet, files }`, oldest first: a
 * commit's files, a merge's those its resolution changes from every
 * parent, and last the work tree's uncommitted files, `sha` null. */
export function changes(root, from) {
  const format = `--format=%x00%H%x09%as%x09%(trailers:key=${TRAILER},valueonly,separator=%x2C )`
  const log = git(root, ['log', '--reverse', '--no-renames', '--cc', format, '--name-only', `${from}..HEAD`])
  const out = log
    .split('\0')
    .filter((entry) => entry.trim())
    .map((entry) => {
      const [head, ...files] = entry.trim().split('\n')
      const [sha, day, said = ''] = head.split('\t')
      const quiet = said.split(',').some((v) => v.trim() === UNCHANGED)
      return { sha, day, quiet, files: files.filter(Boolean) }
    })
  const open = [
    ...git(root, ['diff', '--no-renames', '--name-only', 'HEAD']).split('\n'),
    ...git(root, ['ls-files', '--others', '--exclude-standard']).split('\n'),
  ].filter(Boolean)
  if (open.length) out.push({ sha: null, day: today(), quiet: false, files: open })
  return out
}

/** Each slice whose code changed since `from` after its doc's `updated`,
 * `{ slice, doc, updated, day, by }`, by its folder: `day` the latest
 * day its code changed, `by` the change that day, and `updated` null
 * where its doc has none or there is no doc. */
export function refused(root, from) {
  const latest = new Map()
  for (const change of changes(root, from)) {
    if (change.quiet) continue
    for (const file of change.files) {
      const slice = sliceOf(file)
      if (!slice) continue
      const seen = latest.get(slice)
      if (!seen || change.day >= seen.day) latest.set(slice, change)
    }
  }
  const out = []
  for (const [slice, { day, sha }] of [...latest].sort(([a], [b]) => a.localeCompare(b))) {
    const doc = `${slice}/index.md`
    const path = join(root, doc)
    const updated = existsSync(path) ? updatedOf(readFileSync(path, 'utf8')) : null
    if (updated === null || updated < day) out.push({ slice, doc, updated, day, by: sha })
  }
  return out
}

/** The refusal a lane reads, saying what would fix it. */
export const reason = ({ slice, doc, updated, day, by }) =>
  `${slice}: its code changed on ${day} (${by ? by.slice(0, 12) : 'not yet committed'}), and ${doc} ` +
  (updated ? `says updated = ${updated}` : 'says no updated') +
  `. Bring its doc to the code and write updated = ${day} in its frontmatter, ` +
  `or, for a commit that changes no behavior, end its message with the trailer \`${TRAILER}: ${UNCHANGED}\` ` +
  '(conventions.md, "Docs").'

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.argv[2] ?? '.'
  const from = base(root)
  if (!from) {
    console.log('updated: no main to count the change from')
    process.exit(0)
  }
  const out = refused(root, from)
  for (const slice of out) console.error(reason(slice))
  if (out.length) {
    console.error(`updated: ${out.length} slice${out.length === 1 ? '' : 's'} changed since ${from} after ${out.length === 1 ? 'its' : 'their'} doc's updated`)
    process.exit(1)
  }
  console.log(`updated: every slice changed since ${from} has its doc's updated`)
}
