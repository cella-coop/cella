// A post's dates as git holds them (index.md, the text): it is published
// at the first commit along its history, oldest first and across renames,
// whose frontmatter does not say `draft`, and updated at the newest commit
// that changes it, each by its author date, which a cherry-pick or a
// rebase keeps where it resets the committer's. Its versions are the
// commits from its publication on whose file is published, oldest first,
// so a draft's commits are never one. A root commit dates nothing: a
// repository restarting from one holds every file in it at once, on the
// day of the restart. Each post is read once a build, and a build that
// cannot read the whole history fails rather than date a post wrongly.
import { execFileSync } from 'node:child_process'
import { parse } from 'smol-toml'

export type Dates = { published?: Date; updated?: Date }

/** A commit that changes a post: its hash, its author date, and the post's
 * path from the repository's top as it stood then. */
export type Version = { sha: string; at: Date; path: string }

export type History = Dates & { versions: Version[] }

const git = (root: string, ...args: string[]) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] })

// The checkouts whose history is known whole
const whole = new Set<string>()

function check(root: string) {
  if (whole.has(root)) {
    return
  }
  let shallow: string
  try {
    shallow = git(root, 'rev-parse', '--is-shallow-repository').trim()
  } catch (e) {
    throw new Error(`a post is dated by git, which cannot read the history in ${root} (${(e as Error).message.split('\n')[0]}): build the site in a clone of the repository`)
  }
  if (shallow === 'true') {
    throw new Error(`a post is dated by git, and ${root} is a shallow clone, its history cut: \`git fetch --unshallow\` before a build`)
  }
  whole.add(root)
}

/** Whether a post's file, as a commit holds it, is published: frontmatter
 * that parses and does not say `draft`. One that fails to parse never
 * built, so it published nothing. */
export function published(text: string) {
  const front = text.match(/^\+\+\+\r?\n([\s\S]*?)\r?\n\+\+\+/)?.[1]
  if (front === undefined) {
    return false
  }
  try {
    const { draft } = parse(front)
    return draft !== true && draft !== 'true'
  } catch {
    return false
  }
}

type Commit = { sha: string; root: boolean; at: Date; path: string }

// The commits that change a file, oldest first, each with the file's path
// from the repository's top as it stood then. Git reads them newest first:
// `--reverse` with `--follow` loses every commit before a rename.
function commits(root: string, path: string): Commit[] {
  const log = git(root, 'log', '--follow', '--name-only', '--format=%x00%H%x09%P%x09%aI', '--', path)
  let last = ''
  return log
    .split('\0')
    .filter((c) => c.trim())
    .map((c) => {
      const [head, ...names] = c.split('\n')
      const [sha, parents, at] = head.split('\t')
      last = names.find((n) => n.trim()) ?? last
      return { sha, root: !parents, at: new Date(at), path: last }
    })
    .reverse()
}

const cache = new Map<string, History>()

/** A post's file as a commit holds it. */
export const blob = (v: Version, root = process.cwd()) => git(root, 'show', `${v.sha}:${v.path}`)

/** A post's dates and versions from git, by its file's path from `root`,
 * the site's; none where no commit holds it, as a post only in the
 * working tree. */
export function history(path: string, root = process.cwd()): History {
  const key = `${root}\0${path}`
  const known = cache.get(key)
  if (known) {
    return known
  }
  check(root)
  const all = commits(root, path).filter((c) => !c.root)
  // a commit that leaves the text as it was, as a rename alone does, is no
  // new version
  const versions: Version[] = []
  let last: string | undefined
  for (const { sha, at, path } of all) {
    const text = blob({ sha, at, path }, root)
    if (published(text) && text !== last) {
      versions.push({ sha, at, path })
    }
    last = text
  }
  const found = { published: versions[0]?.at, updated: all.at(-1)?.at, versions }
  cache.set(key, found)
  return found
}

/** A post's dates from git (`history`). */
export function dates(path: string, root = process.cwd()): Dates {
  const { published, updated } = history(path, root)
  return { published, updated }
}
