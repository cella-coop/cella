import type { Slice } from '@cella/org-db'
import { installed } from './registry.ts'
import { kinds, run } from './import.ts'

// The slices above core: every installed feat's and graft's server side,
// as the registry `cella registry` writes from the coop's `app.toml`
// holds them, and the root's own, which may join feats no graft joins: an
// import, which runs the writes of whichever slices read the file's kind
// and records the run in the import feat (`import.ts`). Removing them all
// leaves core standing, as `cella check pruned` proves by building the
// shell with this directory's index emptied (architecture.md, "Removing a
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
// (architecture.md, "When a plugin acts").
export { along, plugins } from './registry.ts'
