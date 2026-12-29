// What a scenario that walks the slices one at a time walks, its line
// `// walks: collections` or `// walks: slices` (architecture/sql.md, "Tests").
// Under `cella test e2e --since`, `CELLA_E2E_WALK` names the slices the
// diff reaches, their collections and their settings pages, and the
// scenario takes those alone, leaving out what belongs to no slice, the
// core's pages and what it reads of the tree as one whole, since a diff
// touching the core walks it whole. Unset, as a run without `--since`
// leaves it, it walks every one.

interface Walked {
  slices: string[]
  collections: string[]
  settings: string[]
}

const named = process.env.CELLA_E2E_WALK
const walked: Walked | undefined = named ? (JSON.parse(named) as Walked) : undefined

// Whether it walks every slice, and what belongs to none.
export const whole = walked === undefined

// Whether it walks the slice, the collection or the settings page named.
export const slice = (name: string) => !walked || walked.slices.includes(name)
export const collection = (name: string) => !walked || walked.collections.includes(name)
export const setting = (name: string) => !walked || walked.settings.includes(name)

// Whether it walks the page at `path`: a settings page by its name, any
// other by its collection, the first segment of its path; the Inbox and
// any page of the core's walk only whole.
export function page(path: string): boolean {
  if (!walked) {
    return true
  }
  const [first, second] = path.split(/[?#]/)[0]!.split('/').filter(Boolean)
  if (first === 'settings') {
    return second !== undefined && setting(second)
  }
  return first !== undefined && collection(first)
}

// What it walks, for a diagnostic: `every slice`, or the slices named.
export const said = walked ? `${walked.slices.join(', ') || 'no slice'}, of the diff` : 'every slice'
