// seed, founding: an org as it is founded from nothing but its legal
// form, by the founding's terms (`membership-motion:scope:found`), whose
// parts each slice writes itself: the founders, each a person with one
// device and an active member holding one share from the founding day,
// seated in the root circle, the form's assembly; and the root's founding
// motion, proposed by the first founder, who signs the founding, which
// the founders decide by consent on that day, each with a stance, and
// which adopts the form's defaults in its order, each worded and
// protected as it reads and taking it, the procedures among them. `keep`
// chooses which defaults it adopts, every one by default. Each device's
// key is the TEST-ONLY key derived from its address and label. `templated`
// builds the terms from a template the motion feat's generator makes
// instead, its founding motion carrying the template's actions and the
// founding naming the template. The seed writes no row of it: `found`
// calls the founding, and the slices' own writes write it.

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
  const actions = rows.filter(keep).map((d) => ({
    kind: 'policy',
    args: {
      kind: d.kind,
      wording: d.legal,
      ...(d.friendly ? { friendly: d.friendly } : {}),
      ...(d.protected ? { protected: d.protected } : {}),
      takes: d.id,
    },
  }))
  return terms({ scope, founders, day, root, from, actions })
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
