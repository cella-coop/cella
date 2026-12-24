import type { Slice } from '@cella/org-db'

// The register as the shell mounts it: no collection of its own, since
// who reads a policy is the circles' to say and core's graft joining them
// mounts its pages. Its public op, which the founding runs as its part,
// and whose request only expands (tools/public.mjs).
export const slice: Slice = {
  name: 'policy',
  core: true,
  public: ['policy:policy:found'],
}
