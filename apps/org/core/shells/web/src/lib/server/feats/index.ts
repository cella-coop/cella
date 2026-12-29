import { declared, type Command, type FormFields, type Slice } from '@cella/org-db'
import { installed } from './registry.ts'
import { imported, kinds } from './import.ts'

// What the Imports page's New form posts: the file, its kind, and
// whether to import it or try it in a dry run, the default.
const fields = {
  file: { kind: 'file', required: true },
  kind: { kind: 'text', required: true },
  mode: { kind: 'text', values: ['dry', 'import'] },
} as const satisfies FormFields

// The Imports page's New form: a file of a kind, as a dry run or not.
// It sits here, not in `import.ts`, since the root reads it as it loads,
// and `import.ts`, which reads the slices, may be loaded first.
const run: Command = {
  op: 'import:run:record',
  fields,
  run: async (posted, deps) => {
    const form = declared('import:run:record', fields, posted)
    const file = form.file('file')
    if (!file) {
      throw new Error('choose a file to import')
    }
    const kind = form.get('kind')
    const dry = form.get('mode') !== 'import'
    const { done } = await imported(deps, kind, file.name, file.bytes, dry)
    return { request: { kind, name: file.name, dry }, done }
  },
}

// The slices above core: every installed feat's and graft's server side,
// as the registry `cella registry` writes from the coop's `app.toml`
// holds them, and the root's own, which may join feats no graft joins: an
// import, which runs the writes of whichever slices read the file's kind
// and records the run in the import feat (`import.ts`). Removing them all
// leaves core standing, as `cella check pruned` proves by building the
// shell with this directory's index emptied (architecture/dependencies.md, "Removing a
// feat").
export const root: Slice = {
  name: 'org',
  extends: {
    imports: {
      about: async () => ({ kinds: kinds().map(({ kind, title, formats }) => ({ kind, title, formats })) }),
      // Read as it is called, never as this module loads: the import's
      // module reads the slices, so either may load first.
      actions: {
        run: {
          op: 'import:run:record',
          get fields() {
            return run.fields
          },
          run: (form, deps, id) => run.run(form, deps, id),
        },
      },
    },
  },
}

export const feats: Slice[] = [...installed, root]

// The plugins' server sides, each its effects on its host's public
// domain events, as the registry writes them for each plugin whose feats
// the coop installs; the shell's registry runs them after the write they
// follow, and in its transaction those `along` a requirement edge
// (architecture/plugins.md, "When a plugin acts").
export { along, plugins } from './registry.ts'
