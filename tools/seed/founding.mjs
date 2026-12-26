// seed, founding: an org as it is founded from nothing but its legal
// form, by the founding's terms (`membership-motion:scope:found`), whose
// parts each slice writes itself: the founders, each a person with one
// device and an active member holding one share from the founding day,
// seated in the root circle, the form's assembly; and the root's founding
// motion, proposed by the first founder, who signs the founding, which
// the founders decide by consent on that day, each with a stance, and
// which adopts the form's defaults in its order, each worded and
// protected as it reads and taking it, the procedures among them, an open
// default granted to whom the example org of its form grants it. `keep`
// chooses which defaults it adopts, every one by default. Each device's
// key is the TEST-ONLY key derived from its address and label. `templated`
// builds the terms from a template the motion feat's generator makes
// instead, its founding motion carrying the template's actions and the
// founding naming the template. The seed writes no row of it: `found`
// calls the founding, and the slices' own writes write it.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { parse } from 'smol-toml'
import { fixture, signer } from '../../apps/org/core/libs/sign/ts/src/index.ts'
import { single } from '../../apps/org/core/libs/db/ts/src/index.ts'
import { foundScope } from '../../apps/org/grafts/membership-motion/server/api/writes.ts'
import { templates } from '../../apps/org/feats/motion/shared/models/index.ts'
import { scoped } from './found.mjs'

// The founding's terms for a founding of `scope` ({ address, name,
// legal_form }) by `founders` ([{ address, name, label }]), whose
// assembly is `root`, on `day`, named `from`.
export async function founding(db, { scope, founders, day, root = 'ag', keep = () => true, from = scope.address }) {
  const { rows } = await db.query(
    'SELECT id, key, kind, legal, friendly, protected FROM policy.default WHERE form = $1 ORDER BY n',
    [scope.legal_form],
  )
  // An open default, a mandate whose wording marks no grantee, is granted
  // to whom the founding motion of the example org of the form grants it
  // (`grantees`): to the members of every circle where that grantee names
  // a circle or a role the scope lacks, left out where that motion grants
  // it to no one, and to the members of the root circle, as the template
  // generator grants it (`policy.open`), where no example org has the
  // form.
  const open = (d) => d.kind === 'mandate' && !/\{\s*(circle|role|members)\s*:/.test(d.legal)
  const named = grantees(scope.legal_form)
  const granted = (d) => {
    if (!named) {
      return `The members of the {members: ${root}} circle hold `
    }
    const before = named.get(d.id)
    const members = before?.match(/^The members of (?:the )?\{\s*members\s*:\s*([a-z-]+)\s*\} circle holds? $/)?.[1]
    return before === undefined ? null : members === root || members === 'every' ? before : 'The members of {members: every} circle hold '
  }
  const actions = rows
    .filter(keep)
    .filter((d) => !open(d) || granted(d) !== null)
    .map((d) => ({
      kind: 'policy',
      args: {
        kind: d.kind,
        wording: open(d) ? `${granted(d)}${d.legal.slice(d.legal.indexOf('{power:'))}` : d.legal,
        ...(d.friendly ? { friendly: d.friendly } : {}),
        ...(d.protected ? { protected: d.protected } : {}),
        takes: d.id,
      },
    }))
  return terms({ scope, founders, day, root, from, actions })
}

// Whom the founding motion of the example org of `form` grants each
// default it takes to, by the default's id: its wording before its
// power, as `The members of {members: every} circle hold `; null where no
// example org has the form. An example org is a fixture of the tree's
// (apps/org/fixtures/<name>/), its founding motion the one its scope
// names (`founding`).
export function grantees(form) {
  const fixtures = new URL('../../apps/org/fixtures/', import.meta.url)
  const read = (dir, file) => {
    const at = new URL(`${dir}/${file}.toml`, fixtures)
    return existsSync(at) ? parse(readFileSync(at, 'utf8')) : {}
  }
  const org = readdirSync(fixtures).find((dir) => read(dir, 'scope').legal_form === form)
  if (!org) {
    return null
  }
  const founding = (read(org, 'motion').motion ?? []).find((m) => m.id === read(org, 'scope').founding)
  return new Map(
    (founding?.action ?? [])
      .filter((a) => a.kind === 'policy' && a.args?.takes && a.args.wording?.includes('{power:'))
      .map((a) => [a.args.takes, a.args.wording.slice(0, a.args.wording.indexOf('{power:'))]),
  )
}

// The terms of a founding by `founders`, whose assembly is `root`, on
// `day`, named `from`, its founding motion carrying `actions` and the
// founding naming the `template` it started from, if any.
async function terms({ scope, founders, day, root, from, actions, template = null }) {
  return {
    form: scope.legal_form,
    motion: `m-${day.slice(0, 4)}-001`,
    from,
    founders: await Promise.all(
      founders.map(async (f) => ({ address: f.address, name: f.name, key: (await fixture(f.address, f.label)).key, alg: 'ed25519', label: f.label, shares: 1 })),
    ),
    root: { circle: root, name: 'Assembly', purpose: 'every member, one vote', procedure: 'consent' },
    decides: {
      title: `Found ${scope.name} and adopt its statutes`,
      body: `The founders adopt the statutes of ${scope.name}, as its legal form's defaults read.`,
      actions,
      stances: founders.map((f) => ({ member: f.address, stance: 'consent' })),
    },
    template,
  }
}

// The founding's terms for a founding of `scope` by `founders`, whose
// assembly is `root`, on `day`, named `from`, from the template the
// generator makes of `parameters` ({ kind, size, books }, the form the
// scope's), on the form's defaults and the build's catalogue as the
// database holds them. Throws the generator's refusal.
export async function templated(db, { scope, founders, day, parameters, root = 'ag', from = scope.address }) {
  const form = scope.legal_form
  const defaults = (await db.query('SELECT key, kind, legal, friendly, protected FROM policy.default WHERE form = $1 ORDER BY n', [form])).rows
  const catalogue = (await db.query('SELECT feat, countries FROM circle.catalogue ORDER BY feat')).rows
  const made = templates.generate({ form, ...parameters }, { defaults, catalogue })
  if ('refused' in made) {
    throw new Error(`${made.refused.reason} ${made.refused.fix}`)
  }
  const { version, hash, actions } = made.template
  return terms({ scope, founders, day, root, from, actions, template: { version, parameters: made.template.parameters, hash } })
}

// Founds `scope` on `db`, an empty log, by `terms`, on `day`: the scope
// named on its database, the verdicts dated that day, and the founding
// signed by its first founder's device. Answers the founding's outcome.
export async function found(db, terms, { scope, founders, day }) {
  await scoped(db, scope)
  await db.query('SELECT set_config($1, $2, false)', ['cella.clock', day])
  const [first] = founders
  const deps = { db, actor: first.address, sign: signer(scope.address, first.address, fixture(first.address, first.label)) }
  const outcome = await single(foundScope)(terms, deps)
  return { outcome }
}
