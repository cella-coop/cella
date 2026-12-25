// Each app: its manifest is its app.toml alone, each feat names its
// category and requires only the app's other feats, a feat's name is
// unique in it, at any depth, and has no hyphen, every graft a feat
// declares sits at some node of it, and each e2e scenario names the
// slices it covers.

import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { isFile, named } from '../repo.mjs'
import { categories } from './model.mjs'

export default function apps(t) {
  const { repo, text, apps, descendants, category, required, parentOf, slicesIn, grafted } = t
  const errors = []
  const fail = (msg) => errors.push(msg)
  for (const app of apps) {
    if (isFile(repo, join(app, 'feat.toml'))) {
      fail(`${app}/feat.toml: an app's manifest is its app.toml alone; move its name and rung into ${app}/app.toml and remove it (architecture/tree.md, "The tree")`)
    }
    for (const d of descendants(app)) {
      if (!categories.includes(category(d))) {
        fail(`${d}/feat.toml: names ${category(d) ? `the category ${category(d)}, none of ${categories.join(', ')}` : 'no category'}; each feat names the category an org finds it in (architecture/feat-flags.md, "Feat flags")`)
      }
      for (const r of required(d)) {
        if (r === basename(d) || !descendants(app).some((x) => basename(x) === r)) {
          fail(`${d}/feat.toml: requires ${r}, which is no other feat of ${app}; a feat requires only its app's other feats`)
        }
      }
    }
    for (const d of descendants(app).filter((d) => parentOf(d) !== app)) {
      fail(`${d}: a feat sits flat in its app's feats/, never in another feat's, ${parentOf(d)}: a feat imports only core (architecture/feats.md, "Feats")`)
    }
    const seen = new Map()
    for (const d of descendants(app)) {
      if (basename(d).includes('-')) {
        fail(`${d}: a feat's name has no hyphen; hyphens join feats in a graft's name`)
      }
      seen.has(basename(d))
        ? fail(`${d}: a feat's name is unique in its app, and ${seen.get(basename(d))} holds it already`)
        : seen.set(basename(d), d)
    }
    const held = new Set([app, ...descendants(app)].flatMap((n) => slicesIn(join(n, 'grafts'))))
    for (const d of descendants(app)) {
      for (const g of grafted(d).filter((g) => !held.has(g))) {
        fail(`${d}: declares graft ${g}, which no node of ${app} holds`)
      }
    }
    // Each e2e scenario's `// covers:` line names slices of the app, its
    // feats and grafts, or `all`, or `core` for the core's alone; and a
    // scenario that drives the shell, importing `./browser.ts` or
    // `./serve.ts` itself or through a helper beside it, has one, or a
    // `// walks:` line, since its imports do not say whose pages it drives
    // (architecture/sql.md, "Tests").
    const e2e = join(app, 'core/shells/web/_e2e')
    const tied = [app, ...descendants(app)].flatMap((n) => slicesIn(join(n, 'plugins')))
    const slices = new Set([...held, ...tied, ...descendants(app).map((d) => basename(d)), 'all', 'core'])
    const helpers = (file) => [...text(join(e2e, file)).matchAll(/(?:from|import)\s*\(?\s*['"]\.\/([^'"]+)['"]/g)].map((m) => m[1])
    const drives = (file, seen = new Set()) => {
      seen.add(file)
      return helpers(file).some((h) => h === 'browser.ts' || h === 'serve.ts' || (!seen.has(h) && existsSync(join(repo, e2e, h)) && drives(h, seen)))
    }
    for (const file of named(repo, e2e, '.test.ts')) {
      const scenario = text(join(e2e, file))
      const covers = scenario.match(/^\/\/ covers: (.*)$/m)
      for (const name of covers ? covers[1].split(/\s+/).filter(Boolean) : []) {
        if (!slices.has(name)) {
          fail(`${e2e}/${file}: covers ${name}, a slice ${app} lacks`)
        }
      }
      // A scenario walking the slices one at a time says what it walks,
      // which reaches each slice its walk takes.
      const walks = scenario.match(/^\/\/ walks: (.*)$/m)
      if (walks && !['collections', 'slices'].includes(walks[1])) {
        fail(`${e2e}/${file}: walks ${walks[1]}, neither \`collections\` nor \`slices\``)
      }
      if (!covers && !walks && drives(file)) {
        fail(`${e2e}/${file}: drives the shell and has no \`// covers: <slice> …\` line naming the slices whose pages it drives, nor a \`// walks:\` line`)
      }
    }
  }
  return errors
}
