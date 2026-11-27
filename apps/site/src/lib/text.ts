// The site's text as every page reads it (index.md, the text). A page is
// the operator's file whole once it exists, and its draft only where they
// have written none. The site's shared text, site.toml, is their entry
// with its draft laid under it, field by field: a field they wrote wins
// whole, one they left out is the draft's. What a draft gives is marked
// drafted, so the dev server underlines it and a release refuses it while
// any remains.
import { getCollection, getEntry, render } from 'astro:content'
import { site as siteSchema } from '../schemas'
import { history } from './history'
import { cardOf } from './meta'
import { stamped } from './versions'

type Json = Record<string, unknown>
const plain = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)
const absent = (v: unknown) => v === undefined || v === null || v === ''

/** The operator's value over the draft's, objects merged key by key, with
 * the paths the draft supplied. */
function merge(own: unknown, draft: unknown, path: string, drafted: Set<string>): unknown {
  if (absent(own)) {
    if (!absent(draft)) {
      drafted.add(path)
    }
    return draft
  }
  if (plain(own) && plain(draft)) {
    const keys = new Set([...Object.keys(own), ...Object.keys(draft)])
    return Object.fromEntries([...keys].map((k) => [k, merge(own[k], draft[k], path ? `${path}.${k}` : k, drafted)]))
  }
  return own
}

/** Whether a field, or the object holding it, is a draft's: an attribute's
 * value, `data-drafted`, or none. */
export type Marks = (path: string) => true | undefined
const marks = (drafted: Set<string>): Marks => (path) => {
  const parts = path.split('.')
  return parts.some((_, i) => drafted.has(parts.slice(0, i + 1).join('.'))) || undefined
}

// A release refuses an entry that still shows a draft's text
const record = (entry: string, drafted: Set<string>) => {
  if (!import.meta.env.DEV && process.env.CELLA_SITE_RELEASE === '1' && drafted.size > 0) {
    throw new Error(`${entry} still shows drafted text (${[...drafted].join(', ')}): write it in src/content/ before a release`)
  }
}

const invalid = (entry: string, error: { issues: { path: PropertyKey[]; message: string }[] }) =>
  new Error(`${entry}: ${error.issues.map((i) => `${i.path.join('.') || '(entry)'} ${i.message}`).join('; ')}; write it in src/content/, or draft it in src/drafts/`)

export async function siteData() {
  const [own] = await getCollection('site')
  const [draft] = await getCollection('siteDrafts')
  const drafted = new Set<string>()
  const parsed = siteSchema.safeParse(merge(own?.data, draft?.data, '', drafted))
  if (!parsed.success) {
    throw invalid('site.toml', parsed.error)
  }
  record('site.toml', drafted)
  return { ...parsed.data, drafted: marks(drafted) }
}

/** Every page's name: a file in the text or the drafts. */
export async function pageNames() {
  const ids = [...(await getCollection('pages')), ...(await getCollection('pageDrafts'))].map((e) => e.id)
  return [...new Set(ids)].sort()
}

/** A page: the operator's file, or its draft where they wrote none, whole
 * and marked drafted; its frontmatter and its body to render. */
export async function page(name: string) {
  const own = (await getCollection('pages')).find((e) => e.id === name)
  const draft = (await getCollection('pageDrafts')).find((e) => e.id === name)
  const entry = own ?? draft
  if (!entry) {
    throw new Error(`there is no page "${name}": write src/content/pages/${name}.mdx`)
  }
  const drafted = !own
  record(`pages/${name}.mdx`, new Set(drafted ? ['the whole page'] : []))
  const { Content } = await render(entry)
  return { ...entry.data, drafted, Content, card: cardOf(name) }
}

/** Every page's entry: the operator's, or a draft of one they have not
 * written. */
async function entries() {
  const own = await getCollection('pages')
  const drafts = (await getCollection('pageDrafts')).filter((d) => !own.some((e) => e.id === d.id))
  return [...own, ...drafts]
}

/** The pages kept from search and from the header's links: a page that
 * says so. */
export async function unlisted() {
  return (await entries()).filter((e) => e.data.unlisted).map((e) => e.id)
}

/** The pages a build leaves out, and its links to them: a page that says
 * `draft`; none in the dev server, which shows them all. */
export async function held() {
  return import.meta.env.DEV ? [] : (await entries()).filter((e) => e.data.draft).map((e) => e.id)
}

/** The page a link of the site goes to: its path's first part, home's
 * empty. */
export const linkedPage = (href: string) => href.replace(/^\/+/, '').split('/')[0]

export const dated = (d: Date) => d.toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' })

// The day a build starts, a post's date where git has none
const today = new Date()

/** The blog's posts, newest first, the drafts after them; draft posts
 * only in the dev server. Each is `published` on its frontmatter's
 * `date`, where it backdates one, or else at the first commit that
 * publishes it (lib/history.ts), and `updated` at the newest commit that
 * changes it, where that falls on a later day, and its `versions`, where
 * it changed since its publication (lib/versions.ts). A draft has no date
 * and shows the blog's `draft` word where one would stand; a post no
 * commit publishes, one only in the working tree, is dated the day of the
 * build, and a release refuses it. */
export async function posts() {
  const all = await getCollection('blog', (p) => import.meta.env.DEV || !p.data.draft)
  return all
    .map((p) => {
      const file = `src/content/blog/${p.id}.mdx`
      const git = history(p.filePath ?? file)
      if (!p.data.date && !git.published && !p.data.draft && !import.meta.env.DEV && process.env.CELLA_SITE_RELEASE === '1') {
        throw new Error(`${file}: no commit publishes it, so git cannot date it: commit it without \`draft\`, or give it a \`date\``)
      }
      if (p.data.draft) {
        return { ...p, published: undefined, updated: undefined, versions: [] }
      }
      const published: Date | undefined = p.data.date ?? git.published ?? today
      const later = git.updated && git.updated > published && dated(git.updated) !== dated(published)
      // a post never changed since its publication has no history to show
      const versions = git.versions.length > 1 ? stamped(p.id, git.versions) : []
      return { ...p, published, updated: later ? git.updated : undefined, versions }
    })
    .sort((a, b) => newest(a, b))
}

// a post's place in time, a draft's after every dated post's
const at = (p: { published?: Date }) => p.published?.valueOf()

/** Posts oldest first, the drafts after them, and by name where two
 * share a day. */
export const oldest = (a: { id: string; published?: Date }, b: { id: string; published?: Date }) =>
  (at(a) ?? Infinity) - (at(b) ?? Infinity) || a.id.localeCompare(b.id)

/** Posts newest first, the drafts after them, and by name where two
 * share a day. */
export const newest = (a: { id: string; published?: Date }, b: { id: string; published?: Date }) =>
  (at(b) ?? -Infinity) - (at(a) ?? -Infinity) || a.id.localeCompare(b.id)

export type Post = Awaited<ReturnType<typeof posts>>[number]

/** A post's older version as the `versions` collection holds it. */
export async function version(post: string, stamp: string) {
  const entry = await getEntry('versions', `${post}/${stamp}`)
  if (!entry) {
    throw new Error(`.astro/versions/${post}/${stamp}.mdx is missing: restart the dev server or the build, which writes every version`)
  }
  return entry
}

/** A heading's parts: plain, and thin where it marks them `*so*`. */
export const parts = (heading: string) =>
  // a written `\n` breaks the line, as a JSX attribute keeps it literal
  heading.replace(/\\n/g, '\n').split(/(\*[^*]+\*)/).filter(Boolean).map((p) => (p.startsWith('*') && p.endsWith('*') ? { thin: true, text: p.slice(1, -1) } : { thin: false, text: p }))
