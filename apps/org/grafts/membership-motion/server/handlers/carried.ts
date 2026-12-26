import { atomic, call, done, single, write, type Deps, type Done, type Write } from '@cella/org-db'
import type { Pending, Permission, Refused, Settled } from '@cella/org-commands'
import { admitting, excludeMember, reinstateMember, suspendMember } from '@cella/org-membership/api'
import { addSeat, amending, arranging, create, enabling, hiding, install, makeRole, remaking, removeSeat, retire, seatRole, showing, unseatRole } from '@cella/org-circle/api'
import { actions } from '@cella/org-circle/models'
import { circles } from '@cella/org-motion/api'
import { endSupport, grantSupport } from '@cella/org-graft-circle-person/api'
import { event, evolve, kept, versions } from '../../shared/models/evolve.ts'
import type { Open } from '../ports/index.ts'

// Membership's commands, each called with one item, answering its write's
// outcome: an effect writes one item at a time.
const suspend = single(suspendMember)
const reinstate = single(reinstateMember)
const exclude = single(excludeMember)

type Args = Record<string, string | number | null | undefined>

const text = (v: unknown) => (v === undefined || v === null ? null : String(v))

// A cap as the motion gives it: a count, or none, null, where it is given
// blank or as none.
const count = (v: unknown) => (v === undefined || v === null || v === '' ? null : Number(v))

// A row's `yes` or `no` as the motion gives it.
const yes = (v: unknown) => String(v ?? '').trim().toLowerCase() === 'yes'

// A member a passing close admitted, with their shares and the seat in
// the root circle the admission gave them.
export interface Admitted {
  member: string
  shares: number
  circle: string
  role: string | null
  seat: number
}

// Admits a member the motion admits, in one effect of the close: the
// membership feat's `admitting`, which makes them a member of the root
// circle, whatever the motion's circle. `membership.admitted`,
// `membership_motion.admits` and `membership_motion.closes` judge it,
// that they were admitted with the shares the motion asks and made a
// member of the root circle; a refused circle membership refuses the
// admission. The subscription that follows it is an
// effect it requires.
function admit(input: { member: string; shares: number; motion: string }, deps: Deps): Promise<Settled<Admitted> | Refused> {
  const request = { member: input.member, shares: input.shares, motion: input.motion }
  return write(deps, {
    op: 'membership:member:admit',
    request,
    state: async (tx) => {
      const admitted = await admitting(tx, request)
      return { member: input.member, shares: input.shares, circle: admitted.circle, role: admitted.role, seat: admitted.seat }
    },
    payload: (v) => ({ ...request, circle: v.circle, role: v.role, seat: v.seat }),
  })
}

// A change of core's circles the motion carries out whose diff reads as
// one (`changes`), keeping what it replaced in this graft's own rows as
// it is written, inside its own state: once core's own handler has made
// the change, the rows the motion's changes kept loaded, the payload its
// entry logs read as the graft's domain event, `replaced`, evolved on
// them, and the row evolve made appended, none where an earlier change
// of the motion's kept it; the fold keeps it again from the entry
// (`membership_motion.keep_replaced`). A change refused and forgone
// rolls its row back with it. The change loads what it decides on by
// circle's own load.
function keeping<T, L>(w: Write<T, L>, open: Open): Write<T, L> {
  return {
    ...w,
    state: async (tx, proof, loaded) => {
      const value = await w.state(tx, proof, loaded)
      const e = event({ n: 0, op: w.op, actor: '', date: '', payload: w.payload(value) as Record<string, unknown>, v: versions })
      if (e) {
        const port = open(tx)
        const before = await port.replaced(e.motion)
        const after = evolve(before, e)
        if (after !== before) {
          await port.keep(after.get(kept(e))!)
        }
      }
      return value
    },
  }
}

// A change the motion carries out, a circle's or a role's terms or the
// layout, kept as `keeping` keeps it, called as a list of one, the
// atomic its op's label declares (architecture.md, "Plural calls"),
// answering that write's outcome; core's other commands it carries out
// are called so by `single`, since a close's effects write one item at a
// time.
function listed<T, L = void>(w: Write<T, L>, deps: Deps, open: Open): Promise<Settled<T> | Refused> {
  const op = w.op as keyof typeof actions
  return single((items: Write<T, L>[], d: Deps) => call(d, op, atomic(actions[op]), items.map((i) => keeping(i, open))))(w, deps)
}

// How each kind of action is carried out: the write it makes, citing the
// motion.
const writes: Record<string, { op: Permission; run: (a: Args, motion: string, deps: Deps, n: number, circle: string, open: Open) => Promise<Settled<unknown> | Pending | Refused> }> = {
  admit: {
    op: 'membership:member:admit',
    run: (a, motion, deps) => admit({ member: String(a.member), shares: Number(a.shares), motion }, deps),
  },
  suspend: { op: 'membership:member:suspend', run: (a, motion, deps) => suspend({ member: String(a.member), motion }, deps) },
  reinstate: { op: 'membership:member:reinstate', run: (a, motion, deps) => reinstate({ member: String(a.member), motion }, deps) },
  exclude: { op: 'membership:member:exclude', run: (a, motion, deps) => exclude({ member: String(a.member), motion }, deps) },
  policy: { op: 'motion:policy:adopt', run: (_, motion, deps, n) => single(circles.adopt)({ motion, n }, deps) },
  end: { op: 'motion:policy:end', run: (_, motion, deps, n) => single(circles.end)({ motion, n }, deps) },
  circle: {
    op: 'circle:circle:create',
    run: (a, motion, deps) => single(create)({ id: String(a.id), name: String(a.name), purpose: text(a.purpose) ?? '', motion }, deps),
  },
  'amend-circle': {
    op: 'circle:circle:amend',
    run: (a, motion, deps, _, __, open) =>
      listed(amending({ circle: String(a.circle), name: text(a.name), purpose: text(a.purpose), procedure: text(a.procedure), motion }), deps, open),
  },
  'arrange-features': {
    op: 'circle:circle:arrange',
    run: (a, motion, deps, _, __, open) => listed(arranging({ circle: String(a.circle), features: String(a.features ?? ''), motion }), deps, open),
  },
  // A row's yes or no as the motion gives it; anything else is refused at
  // its proposal (`membership_motion.arrange_asks`).
  'show-group': {
    op: 'circle:circle:show',
    run: (a, motion, deps, _, __, open) => listed(showing({ circle: String(a.circle), group: String(a.group), shown: yes(a.shown), motion }), deps, open),
  },
  'hide-item': {
    op: 'circle:circle:hide-item',
    run: (a, motion, deps, _, __, open) => listed(hiding({ circle: String(a.circle), item: String(a.item), hidden: yes(a.hidden), motion }), deps, open),
  },
  'enable-feature': {
    op: 'circle:circle:enable',
    run: (a, motion, deps, _, __, open) => listed(enabling({ circle: String(a.circle), feature: String(a.feature), enabled: yes(a.enabled), motion }), deps, open),
  },
  // Feats and categories the coop installs, as the motion names them.
  'install-feat': {
    op: 'circle:circle:install',
    run: (a, motion, deps) => single(install)({ names: String(a.feats ?? ''), motion }, deps),
  },
  // Feats and categories the coop retires, as the motion names them.
  'retire-feat': {
    op: 'circle:circle:retire',
    run: (a, motion, deps) => single(retire)({ names: String(a.feats ?? ''), motion }, deps),
  },
  role: {
    op: 'circle:role:make',
    run: (a, motion, deps) =>
      single(makeRole)({ id: String(a.id), circle: String(a.circle), name: String(a.name), duty: text(a.duty) ?? '', holders: count(a.holders), motion }, deps),
  },
  // A cap the motion leaves out stays as it was; one it gives as none
  // lifts the role's.
  'amend-role': {
    op: 'circle:role:amend',
    run: (a, motion, deps, _, __, open) => listed(remaking({ role: String(a.role), name: text(a.name), duty: text(a.duty), holders: 'holders' in a ? count(a.holders) : undefined, motion }), deps, open),
  },
  seat: {
    op: 'circle:seat:add',
    run: (a, motion, deps) => single(addSeat)({ circle: String(a.circle), member: String(a.member), role: text(a.role), motion }, deps),
  },
  unseat: {
    op: 'circle:seat:remove',
    run: (a, motion, deps) => single(removeSeat)({ circle: String(a.circle), member: String(a.member), role: text(a.role), motion }, deps),
  },
  'seat-role': {
    op: 'circle:role:seat',
    run: (a, motion, deps) => single(seatRole)({ circle: String(a.circle), role: String(a.role), motion }, deps),
  },
  'unseat-role': {
    op: 'circle:role:unseat',
    run: (a, motion, deps) => single(unseatRole)({ circle: String(a.circle), role: String(a.role), motion }, deps),
  },
  // Support a motion grants a named outside person in a circle, as a role,
  // for an organisation, until a day; and its end.
  support: {
    op: 'circle-person:support:grant',
    run: (a, motion, deps) =>
      single(grantSupport)({ circle: String(a.circle), person: String(a.member), role: String(a.role), organisation: String(a.organisation ?? ''), until: String(a.until ?? ''), motion }, deps),
  },
  'end-support': {
    op: 'circle-person:support:end',
    run: (a, motion, deps) => single(endSupport)({ circle: String(a.circle), person: String(a.member), role: String(a.role), motion }, deps),
  },
}


// Carries out what a passing motion decides, in its close's transaction
// after its verdict: each action, in the order proposed, an effect citing
// the close (`write` under `deps.effect`), its actor the member who
// closed it, judged by its guards. A refused one is rolled back and
// forgone, leaving the motion passed and that action undone, as its
// outcome says; the others still go. What reacts to each, an admission's
// subscription among them, is an effect citing it in turn. Whether the
// motion passed comes from its tally, which a secret ballot opens at its
// close.
export async function carried(motion: string, deps: Deps, open: Open): Promise<Done[]> {
  const out: Done[] = []
  for (const m of await open(deps.db).carrying(motion)) {
    const w = writes[m.kind]
    if (w) {
      out.push(done(w.op, await w.run(m.args, motion, deps, m.n, m.circle, open)))
    }
  }
  return out
}
