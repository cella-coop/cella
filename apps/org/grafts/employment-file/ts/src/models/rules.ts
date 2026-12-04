import { rule } from '@cella/org-models'

// Employment-file's rules, declared once as data (architecture.md,
// "Rules, enforced twice"). Its guard in `sql/001-employment-file.sql` is
// the authority, run by the notary; its pg driver lists it and compiles
// each rule to the `WHEN` its guard refuses under, and its conformance
// test holds the two equal, and refusing and allowing alike. That the
// file was uploaded by this write, of its class, about the worker, is the
// file feat's own check, which the guard calls: that rule is SQL's alone.

// What an attachment's guard judges: the worker the payload names, and
// the file it names on their record, as the write leaves it, each null
// where there is none.
export interface Filing {
  worker: string | null
  filed: string | null
}

const attach = 'employment-file:worker:attach'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Filing>({
    on: attach,
    when: (s) => s.worker.exists(),
    refuse: { reason: 'no such worker', fix: 'Name a worker the coop employs.' },
  }),
  rule<Filing>({
    on: attach,
    when: (s) => s.filed.exists(),
    refuse: { reason: 'the file is not on the worker\'s record', fix: 'File it on their record with this write.' },
  }),
  rule({
    on: attach,
    sqlOnly: 'the file feat\'s check, file.stored, its ELSE: the file was uploaded by this write, of class payroll, about the worker',
    refuse: { reason: 'the file was not uploaded by this write as the worker\'s payroll record', fix: 'Upload the file with this write, of class payroll, about the worker.' },
  }),
]
