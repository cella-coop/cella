import { rule } from '@cella/org-models'

// File-membership's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guard in `sql/001-file-membership.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike. That the file was
// uploaded by this write, of its class, about the member, is the file
// feat's own check, which the guard calls: that rule is SQL's alone.

// What a filing's guard judges: the member the payload names, and the
// file it names on their record, as the write leaves it, each null where
// there is none, and who wrote it.
export interface Filing {
  member: string | null
  status: 'invited' | 'active' | 'suspended' | 'exited' | null
  filed: string | null
  actor: string | null
}

const attach = 'file-membership:member:attach'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Filing>({
    on: attach,
    when: (s) => s.member.exists(),
    refuse: { reason: 'no such member', fix: 'Name a member of the coop, or one invited.' },
  }),
  rule<Filing>({
    on: attach,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'a member files only a record of their own', fix: 'File a record of your own.' },
  }),
  rule<Filing>({
    on: attach,
    when: (s) => s.status.ne('exited'),
    refuse: { reason: 'the member has left', fix: 'File a record while invited or a member.' },
  }),
  rule<Filing>({
    on: attach,
    when: (s) => s.filed.exists(),
    refuse: { reason: 'the file is not on the member\'s record', fix: 'File it on their record with this write.' },
  }),
  rule({
    on: attach,
    sqlOnly: 'the file feat\'s check, file.stored, its ELSE: the file was uploaded by this write, of class profile, about the member',
    refuse: { reason: 'the file was not uploaded by this write as the member\'s record', fix: 'Upload the file with this write, of class profile, about yourself.' },
  }),
]
