import { rule } from '@cella/org-models'

// Account-membership's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/001-account-membership.sql`
// are the authority, run by the notary; its pg driver lists them and
// compiles each rule to the `WHEN` its guard refuses under, and its
// conformance test holds the two equal, and refusing and allowing alike.
// A freeze is judged by the member whose capital it freezes.

// What a freeze's guard judges: the member the payload names as the
// holder, every field null where there is none.
export interface Freezing {
  member: string | null
  status: 'invited' | 'active' | 'suspended' | 'exited' | null
  // How they left: by their own withdrawal, or excluded.
  exit: 'withdrew' | 'excluded' | null
}

const freeze = 'account:account:freeze'
const own = 'account:own:freeze'

// In the order each guard tries them: the first that refuses says why,
// in the words its guard says, its reason and its fix, a `{field}` in
// them the value read (architecture/record-changes.md, "Conformance").
export const rules = [
  rule<Freezing>({
    on: [freeze, own],
    when: (s) => s.member.exists(),
    refuse: { reason: 'the holder is no member', fix: 'Freeze the capital of a member.' },
  }),
  rule<Freezing>({
    on: [freeze, own],
    when: (s) => s.status.eq('exited'),
    refuse: { reason: 'the holder is {status}, and only the capital of a member who left is frozen', fix: 'Freeze it once the member has left.' },
  }),
  rule<Freezing>({
    on: own,
    when: (s) => s.exit.eq('withdrew'),
    refuse: { reason: 'the holder left by exclusion, not by their own withdrawal', fix: 'Freeze it by account:account:freeze, citing the motion that excluded them.' },
  }),
]
