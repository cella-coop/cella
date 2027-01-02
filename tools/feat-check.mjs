// feat check: places every package on the feat tree by its path and refuses
// any dependency the tree does not allow. It reads the manifests cargo and
// pnpm already read, never a list kept by hand.
//
// A node's core holds its libraries, one package each
// (core/libs/<lib>/rs|ts), or is one package itself (core/rs|ts); its
// feats, core/feats/<feat>/ts; the grafts joining them,
// core/grafts/<graft>/ts; the notary, core/notary; the plugin barrels,
// core/registry; and its shells, core/shells/<shell>, which are its root.
// A package anywhere else in it is refused. It is what its feats inherit.
//
//   a package in      may depend on
//   a core library    its own core's libraries; its ancestors' cores; never
//                     a feat, nor a core graft
//   a core feat       its own core's libraries, the notary among them; its
//                     ancestors' cores; never another core feat, nor a core
//                     graft
//   a core graft      its own core's libraries, the core feats it joins
//                     and its ancestors' cores
//   a feat            its own packages and its app's core: core's libraries,
//                     feats and grafts; never another feat, a feat it requires
//                     least of all: a requirement is checked at install
//   a graft           the cores of the feats it joins and of their
//                     ancestors; the grafts that join a proper subset of
//                     its feats, found by name wherever they sit (the
//                     graft order)
//   a plugin          its app's core, its barrels among it, and no feat
//                     nor graft; it imports only its own two barrels, its
//                     app's core and its own files; only a node's root
//                     depends on it
//   the barrels       an app's core/registry, generated: the cores of its
//                     app's feats and its own core; only its app's plugins
//                     depend on it
//   a node's root     its own core and ancestors' cores, the cores and
//                     roots of the feats below it, the grafts and plugins
//                     at or below it; a shell, the other shells of its
//                     node
//
// The packages in packages/ stand outside the tree. The brand depends on
// no package of the repository, and any package may depend on it; the
// diagrams depend on the brand alone, and only the site depends on them.
// The site, apps/site, stands outside it too: it depends on the brand and
// the diagrams alone, and no package depends on it. The docs shell,
// apps/docs, stands outside it as the site does, and depends on the brand
// alone.
//
// Every feat sits flat in its app's feats/, never in another feat's, so a
// feat imports only core. A graft sits at the lowest node whose feats hold
// every feat it joins, the app's, and never joins a feat with one nested in
// it. Nor does it join a core feat, the circles
// or the people, which every slice reads already. A feat's name is unique in its app, since it
// names its schema and the grafts that join it.
//
// Each rule is a module of tools/feat-check/, a function of the tree's
// model, tools/feat-check/model.mjs, to its refusals, and this is the thin
// runner that says them; tools/feat-check/index.mjs lists the rules in
// order, and the tools' tests call its `check` in their own process. The
// rules: that every package sits on the tree and depends as the table
// says (depends); that grafts and plugins are named, placed and declared
// (grafts); each app's manifest, feats' categories, requirements and
// names, and e2e scenarios' covers (apps); change flags (flags); that a
// package's relative imports stay inside it and point inward through its
// layers, a rule's body uses only the builder and a socket names what it
// may (laid); through names.mjs that a feat's TypeScript names no other
// feat by its op or its schema (naming); through floats.mjs that no slice
// reads an amount, a rate or a quantity through a JavaScript float
// (money); through ui-check.mjs, tabs.mjs, specs.mjs and faces.mjs the
// client layers' rules (client); that a package's exports are its public
// surface, each export's target in the layer it names (exports); that
// nothing re-exports another package of the tree and only a node's root,
// a shell, imports a slice's app (imports); that a feat's sockets and
// plugs name only core's types and its own (peers), and a socket is
// declared only where a joint plugs it (sockets); that a feat's or
// graft's commands are named for it and declared only in its
// models/commands.ts (commands); that a plugin holds no memory (plugins);
// through sql-check.mjs every SQL file's boundaries, through currency.mjs
// a request's currency, through writes.mjs that no slice writes a table
// it does not own, through powers.mjs every command's power and fold, the
// person each op a holder-scoped mandate covers registers (whose.mjs) and
// a body or threads kept whole, through legal.mjs every legal mandate as
// it was fingerprinted, through states.mjs each status against
// its CHECK, and through reasons.mjs that no reason shows a person
// (boundaries); through guards.mjs that a slice registering a guard holds
// a conformance test (ruled); through calls.mjs, forms.mjs and events.mjs
// that calls are plural, forms declare their fields and domain events
// carry a frozen version (compiled); and that every manifest is TOML
// (manifests).
// `--no-sql` skips the SQL and the compiler, which need the npm install;
// the flake's check runs with it, on the install the built app holds.

import { check } from './feat-check/index.mjs'

const args = process.argv.slice(2)
const repo = args.find((a) => !a.startsWith('--')) ?? process.cwd()
const { errors, said } = await check(repo, { sql: !args.includes('--no-sql') })
if (errors.length) {
  console.error(errors.map((e) => `feat check: ${e}`).join('\n'))
  process.exit(1)
}
console.log(`feat check: ${said}`)
