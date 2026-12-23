import { atomic, call, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { founding as person } from '@cella/org-person/api'
import { founding as circle } from '@cella/org-circle/api'
import { founding as policy } from '@cella/org-policy/api'
import type { FoundTerms, Kind } from '@cella/org-policy'
import { founding as membership } from '@cella/org-membership/api'
import { founding as motion } from '@cella/org-motion/api'
import { granting } from '@cella/org-graft-circle-policy/api'
import { actions } from '../../shared/models/commands.ts'
import { carried as reads, versions } from '../../shared/models/evolve.ts'
import type { Carried, Carrying, Composed, Composing, Founded, Founding, Parts } from '../../shared/models/founding.ts'
import type { Open } from '../ports/index.ts'

const op = 'membership-motion:scope:found' satisfies keyof typeof actions

// A mock coop's founding, as the log's first entry, carrying the state it
// held before its log: its founders, root and motion written by its
// `load` and the rows it carries read; read as evolve reads a founding
// (`carried`), the state every later entry evolves on, and refused where
// it carries none, as its fold refuses one. The log keeps the form, the
// template it started from, the motion, where it came from, how many rows
// of each kind, and the rows themselves as `cella.carry` reads them once
// they are in, each personal value as its commitment, so the fold applies
// them to an empty database before any other entry; and, as `refs`, the
// Refs of the records it carries in, read from those rows
// (`cella.carried_refs`), so core's reference index holds them from the
// founding on.
const carrying = (input: Carrying, open: Open, actor: string): Write<Carried> => ({
  op,
  request: { form: input.form, template: input.template ?? null, motion: input.motion, from: input.from },
  state: async (tx) => {
    const founded = await input.load(tx)
    const { carried, refs } = await open(tx).carried()
    if (!reads({ n: 1, op, actor, date: '', payload: { carried }, v: versions })) {
      throw refusal('the founding carries no rows, so no fold rebuilds the state it holds', 'found the coop on a database its migrations made')
    }
    return { form: input.form, template: input.template ?? null, motion: input.motion, from: input.from, founded, carried, refs }
  },
  payload: (v) => ({ ...v }),
})

// The slices' parts of a founding, each its own write, in the order each
// reads what the one before it wrote: circle's root, the founders seated
// in it, and the circles and installs the founding motion carries;
// person's founders and their devices, each owned by the root; policy's
// first policies, the defaults the founding motion's actions take,
// adopted by it, each granting what it grants; membership's founders as
// members; and motion's founding motion, the founders' stances on it and
// its close, copying the procedure and the electorate of each policy it
// adopted.
const text = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v))

// The founding motion's action `n` as policy's part adopts it: of the
// kind, worded, friendly and protected as the action carries them, the
// founders' terms as they kept or edited them, and taking the default it
// names, where it names one, which policy's part refuses where the
// action does not read as it.
function adopting(a: Composing['decides']['actions'][number], n: number): FoundTerms {
  const takes = text(a.args.takes)
  return {
    n,
    kind: String(a.args.kind) as Kind,
    legal: String(a.args.wording ?? ''),
    friendly: text(a.args.friendly),
    protected: text(a.args.protected),
    ...(takes === null ? {} : { takes }),
  }
}

type Slice = Exclude<keyof Parts, 'circle-policy'>
type Part = { [K in Slice]: { slice: K; write: Write<Parts[K]> } }[Slice]

// The founding motion's actions as the parts write them: each policy as
// policy's part adopts it; and, as the template the founders started from
// makes them, each circle made beside the root, with the founders
// `seated` names in it, every founder where it names none of it; the
// root's procedure as an amendment of the root sets it; and the feats an
// install names, each written by circle's part. An action of another
// kind, and an amendment of another circle or of more than its
// procedure, is refused: a motion after the founding carries it.
function acts(input: Composing) {
  const { motion, root, decides } = input
  const founders = input.founders.map((f) => f.address)
  const defaults: FoundTerms[] = []
  const circles: { circle: string; name: string; purpose: string; seated: string[] }[] = []
  const installs: string[] = []
  let procedure = root.procedure
  for (const [i, a] of decides.actions.entries()) {
    const n = i + 1
    const later = 'Strike it, and carry it by a motion after the founding.'
    if (a.kind === 'policy') {
      defaults.push(adopting(a, n))
    } else if (a.kind === 'circle') {
      const id = String(a.args.id ?? '')
      circles.push({ circle: id, name: String(a.args.name ?? id), purpose: String(a.args.purpose ?? ''), seated: input.seated?.[id] ?? founders })
    } else if (a.kind === 'amend-circle') {
      const { circle: amended, procedure: by, ...rest } = a.args
      if (amended !== root.circle || typeof by !== 'string' || Object.keys(rest).length > 0) {
        throw refusal(`action ${n} of ${motion} amends ${String(amended)} in more than the root's procedure, which a founding sets alone`, later)
      }
      procedure = by
    } else if (a.kind === 'install-feat') {
      installs.push(...String(a.args.feats ?? '').split(',').map((f) => f.trim()).filter((f) => f !== ''))
    } else {
      throw refusal(`action ${n} of ${motion} is a ${a.kind}, and a founding motion adopts policies, makes circles, sets the root's procedure and installs feats alone`, later)
    }
  }
  return { defaults, circles, installs, procedure }
}

function parts(input: Composing, actor: string): Part[] {
  const { root, decides } = input
  const { defaults, circles, installs, procedure } = acts(input)
  return [
    { slice: 'circle', write: circle({ ...root, procedure, founders: input.founders.map((f) => f.address), circles, installs }) },
    { slice: 'person', write: person({ founders: input.founders.map(({ address, name, key, alg, label }) => ({ address, name, key, alg, label })) }) },
    { slice: 'policy', write: policy({ circle: root.circle, form: input.form, motion: input.motion, procedure, defaults }) },
    { slice: 'membership', write: membership({ founders: input.founders.map((f) => ({ member: f.address, shares: f.shares })) }) },
    {
      slice: 'motion',
      write: motion({ circle: root.circle, proposer: actor, title: decides.title, body: decides.body, procedure: root.procedure, actions: decides.actions, stances: decides.stances }),
    },
  ]
}

// A coop's founding from its terms, as the log's first entry: each
// slice's part of it, run in its transaction under its one verdict, as an
// application runs the motion feat's proposal, its state written by that
// slice's own code and its payload logged under the slice's name
// (`parts`), which the founding's fold hands that slice's own fold. Once
// policy's part has adopted the first policies, circle-policy grants what
// each grants, in the motion's order, as the motion feat's adoption has it
// grant, logged under its name. A founding naming no founding motion is
// refused before any part runs: its policies are adopted by it.
const composing = (input: Composing, actor: string): Write<Composed> => {
  let run: Part[] = []
  return {
    op,
    request: { ...input, template: input.template ?? null },
    state: async (tx, proof) => {
      if (!input.motion) {
        throw refusal('the founding names no founding motion', `Name the motion of ${input.root.circle} that adopted the form's defaults.`)
      }
      run = parts(input, actor)
      const founded: Partial<Record<keyof Parts, unknown>> = {}
      for (const p of run) {
        founded[p.slice] = await p.write.state(tx, proof, undefined)
        if (p.slice === 'policy') {
          const granted: Parts['circle-policy'] = []
          for (const { policy } of (founded.policy as Parts['policy']).policies) {
            granted.push({ policy, ...(await granting(tx, policy)) })
          }
          founded['circle-policy'] = granted
        }
      }
      return { form: input.form, template: input.template ?? null, motion: input.motion, from: input.from, parts: founded as Parts }
    },
    payload: (v) => ({
      form: v.form,
      template: v.template,
      motion: v.motion,
      from: v.from,
      parts: {
        ...Object.fromEntries(run.map((p) => [p.slice, (p.write.payload as (value: unknown) => Record<string, unknown>)(v.parts[p.slice])])),
        'circle-policy': v.parts['circle-policy'],
      },
    }),
  }
}

// A coop's founding, as the log's first entry, signed by a founder seated
// in its root: from its terms, by the slices' parts, or carrying a mock
// coop's state; judged by `membership_motion.founds`, which lets it
// settle only on an empty log, as a form cella offers whose defaults its
// policies take, started from no template or one of that form, once its
// root can decide, by a founding motion of the root its founders, each
// seated there with a vote, decided; and appended.
export const founding = (input: Founding, open: Open, actor: string): Write<Founded> =>
  ('load' in input ? carrying(input, open, actor) : composing(input, actor)) as Write<Founded>

// Founds a coop, all or nothing, as its label declares. A coop is founded
// once, so a call holds one founding: a call of several founds none, each
// refused by its place before anything is signed.
export async function found(items: readonly Founding[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Founded>> {
  if (items.length > 1) {
    const reason = `a coop is founded once: a call of ${items.length} foundings founds none`
    return { applied: [], refused: items.map((_, item) => ({ item, reason, fix: 'Call with one founding.' })), entry: null }
  }
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => founding(i, open, deps.actor)))
}
