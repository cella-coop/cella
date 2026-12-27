import { rule } from '@cella/org-models'

// Account-motion's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by the
// notary; its pg driver lists them and compiles each rule to the `WHEN`
// its guard refuses under, and its conformance test holds the two equal,
// and refusing and allowing alike. What a motion asks, carries or
// adopted is its actions, several records: those rules, and the guards
// on what a motion asks whole, are SQL's alone.

// What a guard on a write citing a motion judges: the motion the payload
// cites, by the id it cites, `cited`, and as the docket holds it, its id
// null where there is none.
export interface Citing {
  cited: string | null
  motion: string | null
}

const subscribe = 'account:capital:subscribe'
const withdraw = 'account:capital:withdraw'
const freeze = 'account:account:freeze'
const adopt = 'account:terms:adopt'

// In the order each guard tries them: the first that refuses says why,
// in the words its guard says, its reason and its fix, a `{field}` in
// them the value read (architecture/record-changes.md, "Conformance").
export const rules = [
  rule<Citing>({
    on: [subscribe, withdraw, freeze, adopt],
    when: (s) => s.motion.exists(),
    refuse: { reason: 'no motion {cited}', fix: 'Cite a motion the coop holds.' },
  }),
  rule({
    on: subscribe,
    sqlOnly: 'several records: the cited motion\'s actions, one admitting the member',
    refuse: { reason: 'the motion {motion} does not admit the member', fix: 'Cite the motion that admitted them.' },
  }),
  rule({
    on: [withdraw, freeze],
    sqlOnly: 'several records: the cited motion\'s actions, one excluding the member',
    refuse: { reason: 'the motion {motion} does not exclude the member', fix: 'Cite the motion that excluded them.' },
  }),
  rule({
    on: adopt,
    sqlOnly: 'several records: the policy the terms copy, and the cited motion\'s action that adopted it',
    refuse: { reason: 'the motion {motion} adopted no such rule', fix: 'Cite the motion that adopted the rule the terms copy.' },
  }),
]
