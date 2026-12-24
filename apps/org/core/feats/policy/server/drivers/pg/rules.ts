import type { Guard } from '@cella/org-db'

// Every guard policy registers: its founding's alone, which reads only
// the log's head and is SQL's alone. What else the register refuses,
// `policy.adopt` and `policy.end` raise as a passed motion carries them
// out, so policy declares no rule.
export const guards = [
  {
    fn: 'policy.founds',
    sqlOnly: 'no term at all: policy\'s part of a founding is never a write of its own, so it is refused settled alone, whatever it carries',
  } satisfies Guard,
]
