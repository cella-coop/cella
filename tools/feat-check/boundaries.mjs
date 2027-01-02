// The SQL's boundaries, through the SQL check's one run (sql-check.mjs,
// `facts`), which `cella check public` and `cella check flows` read back,
// and what the TypeScript and the SQL must agree on: a request's currency,
// writes staying home, every command's power and fold, the sockets' plugs,
// a body or threads kept whole, the mandates the fixtures adopt, the ops a
// slice reacts to and each status its CHECK lists. Only where the SQL is
// read: `--no-sql` passes over it.

import { basename, join, relative } from 'node:path'
import { amounted, facts, placed, schemaName, undeclared, unowned, unpriced, uncarried, unread, definers, executes, joined, links, bindings, unshared } from '../sql-check.mjs'
import { agree, covered, declared, embodied, enacted, granted, mandates, unfolded, unfollowed, unregistered, whole } from '../powers.mjs'
import { check as fingerprinted, read as law } from '../legal.mjs'
import { listed } from '../whose.mjs'
import { refuse, scanTs } from '../writes.mjs'
import { agreeStates, lifecycles } from '../states.mjs'
import { personal } from '../reasons.mjs'
import { home } from '../layers.mjs'
import { plugged as fielded } from '../fields.mjs'
import { plugged } from '../attachments.mjs'
import { requests, uncurrenced } from '../currency.mjs'
import { folders, isFile, named, toml } from '../repo.mjs'

export default async function boundaries(t) {
  const { repo, sql, text, apps, byName, place, parentOf, appCore, acts, declaring, sources, sockets } = t
  if (!sql) {
    return { errors: [], tally: {} }
  }
  const { errors: refused, found } = await facts(repo, apps)
  const errors = [...placed(repo, apps), ...refused, ...undeclared(found), ...unowned(found), ...unpriced(found), ...uncarried(found), ...unread(found), ...definers(found), ...executes(found), ...unshared(found)]
  // A command's request holding an amount its op's fold writes holds its
  // currency, read by the TypeScript type its handler takes, as `cella
  // check public` reads one (tools/currency.mjs).
  const amounts = amounted(found)
  if (amounts.size) {
    errors.push(...uncurrenced(amounts, requests(repo)))
  }
  // A graft reads a feat it joins only through its published queries, and
  // a guard through its guard query, with no exception.
  errors.push(...joined(found))
  // A graft's table is a link, a record of its own or a registry, with no
  // exception.
  errors.push(...links(found))
  // A graft's op registers each end it binds, or is declared to bind only
  // a member, with no exception.
  errors.push(...bindings(found))
  // A reason the log keeps names no person (architecture/guards.md, "Guards").
  errors.push(...await personal(repo, apps))
  // What a feat's, a graft's, a core library's or the shell's TypeScript
  // writes outside its own schema, refused with what its SQL does there;
  // what it writes in cella.*, but the notary's; and a call of the
  // notary's write functions, but @cella/org-db's.
  for (const [name, dir] of byName) {
    const p = place(dir)
    const writer = name === '@cella/org-db'
    if (p?.kind === 'graft') {
      found.foreign.push(...await scanTs(repo, dir, p.name, schemaName(p.name)))
    } else if (p?.kind === 'core' && parentOf(p.node)) {
      found.foreign.push(...await scanTs(repo, dir, basename(p.node), basename(p.node)))
    } else if (p?.kind === 'core') {
      const lib = p.lib ?? p.graft ?? basename(p.node)
      found.foreign.push(...await scanTs(repo, dir, lib, schemaName(lib), { notary: lib === 'notary', writer }))
    } else if (p?.kind === 'plugin') {
      // A plugin holds no memory and writes no SQL: every write in its
      // src is refused, as the shell's is.
      found.foreign.push(...await scanTs(repo, dir, p.name, null))
    } else if (p?.kind === 'root') {
      // The shell owns no schema and writes no SQL: every write in its
      // src is refused, of a slice's table or of cella.*.
      found.foreign.push(...await scanTs(repo, dir, name, null))
    }
  }
  errors.push(...refuse(found.foreign))
  // A feat's or graft's ops, and those of a core library that has
  // actions, not the app core's own types.
  const owned = [...byName.values()].filter((d) => {
    const p = place(d)
    return p && !(appCore(p) && !acts(d))
  })
  const ops = await declared(repo, owned)
  errors.push(...agree(ops, found.powers, found.cites, found.stances), ...covered(ops, found))
  // Every action's fold: one with none is refused, as one with no power
  // is (architecture/commands.md, "Folds").
  errors.push(...unfolded(ops, found.folds ?? []))
  // An attachments socket names one of its own feat's powers, and its SQL
  // plugs the same (tools/attachments.mjs); a field socket alike
  // (tools/fields.mjs).
  const { attached, fielded: fields } = sockets()
  for (const feat of new Set([...attached.keys(), ...(found.plugs ?? []).map((p) => p.owner)])) {
    errors.push(...plugged(feat, attached.get(feat) ?? [], found.plugs ?? [], found.powers))
  }
  for (const feat of new Set([...fields.keys(), ...(found.fieldPlugs ?? []).map((p) => p.owner)])) {
    errors.push(...fielded(feat, fields.get(feat) ?? [], found.fieldPlugs ?? [], found.powers))
  }
  // A feat's body or threads kept whole: their commands, powers, folds,
  // the mention table, the reaction guard and the session's mount.
  const feats = [...byName.values()]
    .map((d) => [d, place(d)])
    .filter(([, p]) => p?.kind === 'core' && parentOf(p.node) && !p.lib && !p.graft)
    .map(([d, p]) => {
      const api = join(d, home(join(repo, d), 'api'))
      // A feat mounts one body per kind it keeps one for; several where
      // more than one of its collections does, as account's and
      // returns' do.
      const mounts = named(repo, api).reduce((n, f) => n + (text(join(api, f)).match(/^\s+body:\s*[{\w]/gm) ?? []).length, 0)
      // Its server's TypeScript outside its `_tests/`, whose SQL saves its
      // body through core body's `cella.body_logged`.
      const server = sources(d)
        .filter((f) => /\.(ts|mts)$/.test(f) && relative(d, f).split('/')[0] === 'server' && !f.split('/').includes('_tests'))
        .map((path) => ({ path, text: text(path) }))
      return { name: basename(p.node), dir: d, file: declaring(d), mounts, sources: server }
    })
  errors.push(...whole(feats, ops, found))
  errors.push(...embodied(repo, feats))
  // The mandates each app's fixtures adopt, and the legal mandates its
  // packs enact, which every power must be among; each op a mandate
  // scoped to its holder covers registers whose record it concerns, but
  // those tools/whose.mjs lists; and each legal mandate stands as
  // apps/org/legal.json fingerprints it (tools/legal.mjs).
  const enacting = law(repo)
  const grants = enacted(Object.values(enacting.rows))
  for (const app of apps) {
    for (const name of folders(repo, join(app, 'fixtures'))) {
      const file = join(app, 'fixtures', name, 'motion.toml')
      if (isFile(repo, file)) {
        grants.push(...mandates(toml(repo, file).motion, name))
      }
    }
  }
  errors.push(...granted(ops, grants, found.stances))
  errors.push(...unregistered(ops, grants, found.own ?? [], listed, found.stances, found.actors ?? []))
  errors.push(...fingerprinted(repo).errors)
  // Each op a slice reacts to (`on`) is one a row of `cella.follows` its
  // own SQL registers lets an effect follow.
  const reacting = []
  for (const dir of byName.values()) {
    const p = place(dir)
    const owner = p?.kind === 'graft' ? p.name : p?.kind === 'core' ? basename(p.node) : null
    for (const file of owner ? sources(dir) : []) {
      reacting.push({ file, owner, text: text(file) })
    }
  }
  errors.push(...unfollowed(reacting, found.follows))
  // Each slice's lifecycles, held equal to the CHECK on the column each
  // names, in the slice's own schema.
  const slices = []
  for (const dir of byName.values()) {
    const p = place(dir)
    const schema = p?.kind === 'graft' ? schemaName(p.name) : p?.kind === 'core' && parentOf(p.node) ? basename(p.node) : null
    if (schema) {
      slices.push({ dir, schema })
    }
  }
  const states = await lifecycles(repo, slices)
  errors.push(...agreeStates(states, found.listed ?? []))
  return { errors, tally: { actions: ops.length, statuses: states.length } }
}
