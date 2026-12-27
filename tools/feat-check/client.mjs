// The client layers' rules (tools/ui-check.mjs): CSS only in the UI core,
// state and effects only in hooks, no module-level mutable state, no
// server layer imported by a client one, no legacy Svelte or SvelteKit
// form, and no form on a record's page whose write no page predicts. A
// record's page shows at most four tabs, which the slice owning its
// collection chooses (tools/tabs.mjs). A slice declares its views by
// core's specs, and no handle is minted from another slice's name
// (tools/specs.mjs). Other slices reach a feat only through its public
// face: of its bindings, a view handle, a plug or a socket, never its
// components nor its hooks (tools/faces.mjs).

import { checkFaces } from '../faces.mjs'
import { checkMints, checkSpecs } from '../specs.mjs'
import { checkTabs } from '../tabs.mjs'
import { checkUi } from '../ui-check.mjs'

export default function client({ repo, onTree }) {
  return [...checkUi(repo, onTree), ...checkTabs(repo, onTree), ...checkSpecs(repo, onTree), ...checkMints(repo, onTree), ...checkFaces(repo, onTree)]
}
