import { ordered, type Commands } from '@cella/org-commands'

// Policy's one command, its part of a coop's founding: every other write
// of the register is a passed motion's, which adopts and ends a policy in
// its own transaction. Its first policies stand or fall together, as the
// founding does (architecture/record-changes.md, "Plural calls").
export const actions = {
  // the founding's first policies, each a default of the coop's legal
  // form, the root's procedure among them: the log's first entry, before
  // any policy grants a power, all or nothing as the founding is
  'policy:policy:found': ordered({ check: 'first', atomic: true }),
} satisfies Commands
