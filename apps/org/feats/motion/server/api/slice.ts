import { plural, type Slice } from '@cella/org-db'
import { verdicts } from '@cella/org-commands'
import { actions } from '../../shared/models/commands.ts'
import { kinds as policyKinds } from '@cella/org-policy'
import { defaults, register } from '@cella/org-policy/api'
import { castBallot, close, postMessage, propose, ranked, vote } from './writes.ts'
import { authors, due, motion, motions, kinds, listing, procedures } from '../drivers/pg/motion.ts'
import type { Stance } from '../../shared/models/motion.ts'
import * as forms from './forms.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { readable } from './readable.ts'

// The feat's server side as the shell mounts it: the motions, a new
// one with what it decides, a stance and a message as the acting member,
// and closing a motion.
export const slice: Slice = {
  name: 'motion',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: [
    'motion:ballot:cast',
    'motion:message:post',
    'motion:motion:close',
    'motion:motion:found',
    'motion:motion:propose',
    'motion:motion:vote',
    'motion:policy:adopt',
    'motion:policy:end',
  ],
  // Its verdicts, which a record's page judges by their own guards
  // before it draws them (architecture/code.md, "Immediate intent").
  verdicts: verdicts(actions),
  queries: { ...contract, ...queries, readable },
  // A motion still open past its deadline closes itself, the scope
  // closing it (index.md, "At its deadline").
  due: { collection: 'motions', write: 'close', ids: due },
  collections: {
    motions: {
      list: listing,
      about: async (db, actor) => ({
        kinds: await kinds(db),
        authors: await authors(db, actor ?? null),
        procedures: await procedures(db),
        // The choices a policy's kind, what it replaces, the procedure that
        // alone changes it and the default it takes are offered from.
        policyKinds,
        policies: (await register(db)).filter((p) => p.ends === null).map((p) => ({ value: p.id, label: `${p.id}: ${p.sentence}` })),
        protections: (await procedures(db)).map((p) => ({ value: p.id, label: p.label })),
        defaults: (await defaults(db)).map((d) => ({ value: d.id, label: `${d.form}: ${d.sentence}` })),
      }),
      item: async (db, id) => (await motion(db, [id]))[0] ?? null,
      index: async (db) => (await motions(db)).map((d) => ({ id: d.id, title: d.title, sub: d.id })),
      actions: {
        propose: plural('motion:motion:propose', (form, _, deps) => forms.propose(form, deps.db), propose, forms.proposed),
        vote: plural(
          'motion:motion:vote',
          (form, id, deps) => ({ motion: id ?? '', member: deps.actor, stance: form.get('stance') as Stance }),
          vote,
          forms.voted,
        ),
        close: plural('motion:motion:close', (_, id) => ({ motion: id ?? '' }), close, forms.recorded),
        cast: plural('motion:ballot:cast', (form, id, deps) => forms.ranking(form, id ?? '', deps.actor), castBallot, forms.ranked),
        post: plural('motion:message:post', (form, id, deps) => forms.post(form, id ?? '', deps.actor), postMessage, forms.posted),
      },
    },
  },
  // A ranked ballot gives its member's stance, an effect citing it.
  on: {
    'motion:ballot:cast': ranked,
  },
}
