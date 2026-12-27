// The fold, as the scenarios run it: `cella fold` of a database's log
// into a fresh one beside it, and the rows of every state table of each,
// as the state hash reads them, to compare the two whole where a scenario
// writes only slices that fold (architecture/commands.md, "Folds").
import pg from 'pg'
import { against, logged } from '@cella/org-expense/api'
import { base, currencies, exponent } from '@cella/org-db'
import { replay } from '@cella/org-expense/models'
import { against as billAgainst } from '@cella/org-bill/api'
import * as bill from '@cella/org-bill/models'
import { against as membershipAgainst } from '@cella/org-membership/api'
import * as membership from '@cella/org-membership/models'
import { against as taskAgainst } from '@cella/org-task/api'
import * as task from '@cella/org-task/models'
import { against as meetingAgainst } from '@cella/org-meeting/api'
import * as meeting from '@cella/org-meeting/models'
import { against as invoiceAgainst } from '@cella/org-invoice/api'
import * as invoice from '@cella/org-invoice/models'
import { against as timesheetAgainst } from '@cella/org-timesheet/api'
import * as timesheet from '@cella/org-timesheet/models'
import { against as payslipAgainst } from '@cella/org-payslip/api'
import * as payslip from '@cella/org-payslip/models'
import { against as contactAgainst } from '@cella/org-contact/api'
import * as contact from '@cella/org-contact/models'
import { against as documentAgainst } from '@cella/org-document/api'
import * as document from '@cella/org-document/models'
import { against as projectAgainst } from '@cella/org-project/api'
import * as project from '@cella/org-project/models'
import { against as employmentAgainst } from '@cella/org-employment/api'
import * as employment from '@cella/org-employment/models'
import { against as accountAgainst } from '@cella/org-account/api'
import * as account from '@cella/org-account/models'
import { against as returnsAgainst } from '@cella/org-returns/api'
import * as returns from '@cella/org-returns/models'
import { against as motionAgainst } from '@cella/org-motion/api'
import * as motion from '@cella/org-motion/models'
import { against as transactionAgainst } from '@cella/org-transaction/api'
import * as transaction from '@cella/org-transaction/models'
import { against as fileAgainst } from '@cella/org-file/api'
import * as file from '@cella/org-file/models'
import { against as importAgainst } from '@cella/org-import/api'
import * as imported from '@cella/org-import/models'
import { against as reportAgainst } from '@cella/org-report/api'
import * as report from '@cella/org-report/models'
import { against as fieldAgainst } from '@cella/org-field/api'
import * as field from '@cella/org-field/models'
import { against as blobAgainst } from '@cella/org-blob/api'
import * as blob from '@cella/org-blob/models'
import { against as personAgainst } from '@cella/org-person/api'
import * as person from '@cella/org-person/models'
import { against as circleAgainst } from '@cella/org-circle/api'
import * as circle from '@cella/org-circle/models'
import { against as policyAgainst } from '@cella/org-policy/api'
import * as policy from '@cella/org-policy'
import { against as receiptAgainst } from '@cella/org-graft-expense-file/api'
import * as receipt from '@cella/org-graft-expense-file/models'
import { against as rebillAgainst } from '@cella/org-graft-expense-project/api'
import * as rebill from '@cella/org-graft-expense-project/models'
import { against as postingAgainst } from '@cella/org-graft-expense-transaction/api'
import * as expenseTransaction from '@cella/org-graft-expense-transaction/models'
import { against as billPostingAgainst } from '@cella/org-graft-bill-transaction/api'
import * as billTransaction from '@cella/org-graft-bill-transaction/models'
import { against as invoicePostingAgainst } from '@cella/org-graft-invoice-transaction/api'
import * as invoiceTransaction from '@cella/org-graft-invoice-transaction/models'
import { against as payslipPostingAgainst } from '@cella/org-graft-payslip-transaction/api'
import * as payslipTransaction from '@cella/org-graft-payslip-transaction/models'
import { against as distributionPostingAgainst } from '@cella/org-graft-returns-transaction/api'
import * as returnsTransaction from '@cella/org-graft-returns-transaction/models'
import { against as capitalAgainst } from '@cella/org-graft-account-membership-transaction/api'
import * as capital from '@cella/org-graft-account-membership-transaction/models'
import { against as carryAgainst } from '@cella/org-graft-account-transaction/api'
import * as carry from '@cella/org-graft-account-transaction/models'
import { against as instalmentsAgainst } from '@cella/org-graft-account-membership-payslip-transaction/api'
import * as instalments from '@cella/org-graft-account-membership-payslip-transaction/models'
import { against as creditAgainst } from '@cella/org-graft-account-membership-returns-transaction/api'
import * as credit from '@cella/org-graft-account-membership-returns-transaction/models'
import { against as mandateAgainst } from '@cella/org-graft-circle-policy/api'
import * as circlePolicy from '@cella/org-graft-circle-policy/models'
import { against as replacedAgainst } from '@cella/org-graft-membership-motion/api'
import * as membershipMotion from '@cella/org-graft-membership-motion/models'
import { against as readingAgainst } from '@cella/org-graft-document-membership/api'
import * as documentMembership from '@cella/org-graft-document-membership/models'
import { against as keptAgainst } from '@cella/org-graft-document-meeting/api'
import * as documentMeeting from '@cella/org-graft-document-meeting/models'
import { against as markAgainst } from '@cella/org-graft-meeting-membership/api'
import * as meetingMembership from '@cella/org-graft-meeting-membership/models'
import { against as tablingAgainst } from '@cella/org-graft-meeting-motion/api'
import * as meetingMotion from '@cella/org-graft-meeting-motion/models'
import { against as adoptionAgainst } from '@cella/org-graft-document-motion/api'
import * as documentMotion from '@cella/org-graft-document-motion/models'
import { against as candidacyAgainst } from '@cella/org-graft-employment-membership/api'
import * as employmentMembership from '@cella/org-graft-employment-membership/models'
import { against as approvalAgainst } from '@cella/org-graft-motion-returns/api'
import * as motionReturns from '@cella/org-graft-motion-returns/models'
import { against as filingAgainst } from '@cella/org-graft-project-task/api'
import * as projectTask from '@cella/org-graft-project-task/models'
import { against as bookingAgainst } from '@cella/org-graft-project-timesheet/api'
import * as projectTimesheet from '@cella/org-graft-project-timesheet/models'
import { against as minutesAgainst } from '@cella/org-graft-payslip-timesheet/api'
import * as payslipTimesheet from '@cella/org-graft-payslip-timesheet/models'
import { against as assignmentAgainst } from '@cella/org-graft-membership-task/api'
import * as membershipTask from '@cella/org-graft-membership-task/models'
import { against as billingAgainst } from '@cella/org-graft-contact-invoice/api'
import * as contactInvoice from '@cella/org-graft-contact-invoice/models'
import { against as commissionAgainst } from '@cella/org-graft-contact-project/api'
import * as contactProject from '@cella/org-graft-contact-project/models'
import { against as chargeAgainst } from '@cella/org-graft-invoice-project/api'
import * as invoiceProject from '@cella/org-graft-invoice-project/models'
import { against as membershipProjectAgainst } from '@cella/org-graft-membership-project/api'
import * as membershipProject from '@cella/org-graft-membership-project/models'
import { cella } from './cluster.ts'

// Folds `db`'s log into `<db>_fold` and compares the folded slices; what
// `cella fold` printed.
export function folded(db: string): string {
  return cella(['fold', db, '--into', `${db}_fold`, '--compare'])
}

// Each state table of `db` with a digest of its rows, by the table's
// name, the folded slices' and the others' alike.
export async function tables(db: string): Promise<Record<string, string>> {
  const c = new pg.Client({ database: db })
  await c.connect()
  try {
    const { rows } = await c.query<{ tab: string; rows: string }>(
      `SELECT tab, md5(string_agg(r, E'\\n' ORDER BY r COLLATE "C")) AS rows
       FROM cella.state_rows(ARRAY(SELECT DISTINCT schema FROM cella.state)) GROUP BY tab`,
    )
    return Object.fromEntries(rows.map((r) => [r.tab, r.rows]))
  } finally {
    await c.end()
  }
}

// Drops the database `folded` made.
export async function unfold(db: string): Promise<void> {
  const c = new pg.Client()
  await c.connect()
  await c.query(`DROP DATABASE IF EXISTS ${c.escapeIdentifier(`${db}_fold`)} WITH (FORCE)`)
  await c.end()
}

// The writes a graft folds that post to the journal, each calling
// `transaction.fold_record` with the entry its payload names and its
// `posting`; one whose payload names no entry, as an invoice's payment
// that merged, posts nothing. A carry's, a member's capital's and a part's
// credit's, account-transaction's, account-membership-transaction's and
// account-membership-returns-transaction's, each graft reads by its own
// keys (`posting`).
const posting = new Set([
  'bill:bill:approve', 'bill:bill:pay', 'expense:expense:approve', 'expense:expense:reimburse', 'invoice:invoice:issue', 'invoice:invoice:payment',
  'invoice:invoice:void', 'payslip:run:approve', 'payslip:run:pay', 'returns:distribution:distribute',
])
const posted: transaction.Posting = (e) => {
  const grafted = carry.posting(e) ?? capital.posting(e) ?? credit.posting(e)
  if (grafted) {
    return grafted
  }
  const p = e.payload.posting as Record<string, unknown> | undefined
  return posting.has(e.op) && typeof e.payload.entry === 'string' && p ? { entry: e.payload.entry, posting: p } : null
}

// The writes an attaching graft folds that store a file, each calling
// `file.fold_storing` with its whole payload; a claim only where it names
// a receipt.
const storing = new Set(['expense-file:expense:attach'])
const stored: file.Stores = (e) =>
  storing.has(e.op) || (e.op === 'expense:expense:capture' && typeof e.payload.file === 'string') ? e.payload : null

// The writes a host folds that store a blob, each calling
// `blob.fold_storing` with its whole payload, through file's: an upload,
// and every write storing a file; and a motion's proposal, each file its
// options attach by `blob.fold_attaching`, as motion's fold calls it.
const attached = (e: blob.Entry) =>
  ((e.payload.offered as { attached?: Record<string, unknown> | null }[] | undefined) ?? []).flatMap((o) => (o.attached ? [o.attached] : []))
const blobbed: blob.Stores = (e) => (e.op === 'file:file:upload' ? e.payload : e.op === 'motion:motion:propose' ? attached(e) : stored(e))

// The writes that bring a person in, each calling person's folds with its
// whole payload, read by person's own keys: an invitation enters the
// person its `name` names, an acceptance enrols the first device its
// `device` labels, a hire enters the person its `entered` names and
// enrols the device its `label` labels, an agent's device its operator
// enrols is enrolled as its `label` labels it and one it revokes is
// revoked by its `key`, an agent brought in is entered as its `name`
// names it, and a person contact enters the person its `entered` names;
// one the scope knew already carries no name. A first device, a
// browser's, is Ed25519, and an agent's names its algorithm.
const hosted: person.Hosts = (e) => {
  const p = e.payload
  switch (e.op) {
    case 'membership:member:invite':
      return p.name === undefined ? null : { entered: { address: String(p.member), name: p.name } }
    case 'membership:member:accept':
      return { enrolled: { address: String(p.member), key: String(p.key), alg: 'ed25519', label: p.device } }
    case 'employment:worker:hire':
      return {
        entered: p.entered === undefined ? null : { address: String(p.worker), name: p.entered },
        enrolled: { address: String(p.worker), key: String(p.key), alg: 'ed25519', label: p.label },
      }
    case 'circle-person:agent:add':
      return { entered: { address: String(p.agent), name: p.name } }
    case 'circle-person:device:enrol':
      return { enrolled: { address: String(p.agent), key: String(p.key), alg: p.alg, label: p.label } }
    case 'circle-person:device:unenrol':
      return { revoked: { key: String(p.key) } }
    case 'contact:contact:add': {
      const entered = p.entered as Record<string, unknown> | null | undefined
      const values = p.values as Record<string, unknown>
      return entered ? { entered: { address: String(values.person), name: entered.name, email: entered.email, phone: entered.phone } } : null
    }
  }
  return null
}

// The member an admission makes a member of the root circle, by a
// motion or none, which circle's evolve seats from what the admission
// carries, as `circle.fold_admitting` does.
const admits: circle.Admits = (e) => (e.op === 'membership:member:admit' ? e.payload : null)

// The tenures a placing of a project's members seated and ended, held
// for the project, which circle's evolve makes from what the placing
// carries, as `circle.fold_tenures` does.
const holds: circle.Holds = (e) => (e.op === 'membership-project:project:place' ? (e.payload.tenures as ReturnType<circle.Holds>) ?? null : null)

// The circle memberships a worker's hire made and their leaving ended,
// which circle's evolve makes from what each carries, as
// `circle.fold_members` does.
const joins: circle.Joins = (e) =>
  e.op === 'employment:worker:hire' || e.op === 'employment:worker:end' ? (e.payload.members as ReturnType<circle.Joins>) ?? null : null

// Replay equality (architecture/getting-there.md, "Replay equality"): core's circles', expense's, bill's,
// membership's, task's, meeting's, invoice's, timesheet's, payslip's, contact's, document's, project's, employment's, motion's, account's, returns', transaction's, file's, import's, report's, field's, blob's, person's and policy's state, and expense-file's, expense-project's, expense-transaction's, bill-transaction's, invoice-transaction's, payslip-transaction's, returns-transaction's, account-membership-transaction's, account-transaction's, account-membership-payslip-transaction's, account-membership-returns-transaction's, project-task's, project-timesheet's, payslip-timesheet's, membership-task's, contact-invoice's, contact-project's, invoice-project's, membership-project's, membership-motion's, document-membership's, document-motion's, employment-membership's, motion-returns', document-meeting's, meeting-membership's, meeting-motion's and core's circle-policy's, the grafts', each evolved from `db`'s log by its
// model and compared, row for row, with its fold, `into`, `<db>_fold` as
// `folded` makes it unless named: how many circles, roles, seats, expenses, bills, memberships,
// tasks, meetings and their agenda items, invoices, timesheet entries and months, payslip runs, contacts, documents, projects, workers, motions, accounts, distributions, journal entries, files, imports, reports, fields, fills, blobs, attachments, people, devices, policies, receipts, rebills, postings, the postings of bills, invoices, payslip runs and distributions, the members' capital records, the carries, the instalment records, the credits, replaced rows, readings, adoptions, candidacies, approvals, minutes, marks, tablings, mandates, copies, filings, bookings, timed payslips, assignments, billings, commissions, charges, budget shares and project members it evolved, and each way the fold differs. A policy's terms, which circle-policy's evolve grants by, are the action of the motion that carried it, as motion's evolve holds it. A meeting's minutes, which document-meeting starts by `document.fold_creating`, document's evolve starts from the creation its minute entry carries; a membership's application, whose motion membership-motion proposes by `motion.fold_proposal`, motion's evolve proposes from the proposal its entry carries. A member's shares an extender
// credits, by employing a part of the work share, membership's evolve
// applies as `credited`, read by that graft's own key (`crediting`), as its
// fold calls `membership.fold_credit`. The accounts a
// graft's write opens through account's folds, a carry's by
// `account.fold_opening` and a subscription's by `account.fold_holding`,
// account's evolve opens from what their entry names, read by the graft's
// own keys (`opening`, `holding`), as the graft's fold calls them. An entry a graft's write posts by `transaction.fold_record`,
// transaction's evolve posts from the posting its entry carries (`posted`).
// A file an attaching graft's write stores by `file.fold_storing`, file's
// evolve stores from the store its entry carries (`stored`), and blob's
// its blob, as from an upload's (`blobbed`), and a motion's proposal its
// options' files. A person a feat's write
// enters and the first device it enrols, which that write hands person's
// folds, person's evolve makes from what its entry carries (`hosted`).
// A policy a passed motion's adoption registers and one its end ends,
// which that write hands `policy.adopt` and `policy.end`, policy's
// evolve makes from what the write carries for it (`registers`).
export async function evolved(db: string, into = `${db}_fold`): Promise<{ circles: number; roles: number; seats: number; expenses: number; bills: number; memberships: number; tasks: number; meetings: number; agenda: number; invoices: number; entries: number; months: number; runs: number; contacts: number; documents: number; projects: number; workers: number; motions: number; accounts: number; distributions: number; journal: number; files: number; imports: number; reports: number; fields: number; fills: number; blobs: number; attachments: number; people: number; devices: number; policies: number; receipts: number; rebills: number; postings: number; billPostings: number; invoicePostings: number; payslipPostings: number; distributionPostings: number; capital: number; carries: number; instalments: number; credits: number; replaced: number; readings: number; minutes: number; marks: number; tablings: number; adoptions: number; candidacies: number; approvals: number; mandates: number; copies: number; filings: number; bookings: number; timed: number; assignments: number; billings: number; commissions: number; charges: number; shares: number; placed: number; differ: string[] }> {
  const source = new pg.Client({ database: db })
  const fold = new pg.Client({ database: into })
  try {
    await source.connect()
    await fold.connect()
    const log = await logged(source)
    const structure = circle.replay(log, admits, holds, joins)

    const expenses = replay(log, base)
    const bills = bill.replay(log, base)
    const memberships = membership.replay(log, (e) => {
      const c = credit.crediting(e)
      return c ? [membership.credited(e.n, c.member, e.date, c.holds)] : []
    })
    const tasks = task.replay(log)
    const meetings = meeting.replay(log)
    const invoices = invoice.replay(log, base)
    const timesheets = timesheet.replay(log)
    const runs = payslip.replay(log, base)
    const contacts = contact.replay(log)
    const documents = document.replay(log, (e) => (e.op === 'meeting:meeting:minute' ? ((e.payload.created as Record<string, unknown> | null) ?? null) : null))
    const projects = project.replay(log, base)
    const workers = employment.replay(log)
    const motions = motion.replay(log, (e) => (e.op === 'membership:member:apply' ? e.payload : null))
    const accounts = account.replay(log, (e) => {
      const held = capital.holding(e)
      return held ? [account.held(e.n, held.code, held.parent, held.holder, held.label)] : (carry.opening(e) ?? []).map((a) => account.opened(e.n, a.code, a.label))
    })
    const distributions = returns.replay(log, base)
    const journal = transaction.replay(log, base, posted)
    const files = file.replay(log, stored)
    const imports = imported.replay(log)
    const reports = report.replay(log)
    const fields = field.replay(log)
    const blobs = blob.replay(log, blobbed)
    const people = person.replay(log, hosted)
    // What a passed motion's adoption and end carry for the register, read
    // by policy's own keys: an adoption's terms from the action of the
    // motion that carried it, as motion's evolve holds it, with the policy,
    // day and hash its entry names; an end's from its entry.
    const registers: policy.Carries = (e) => {
      const p = e.payload
      if (e.op === 'motion:policy:adopt') {
        const a = motions.actions.get(motion.acted({ motion: String(p.motion), n: Number(p.n) }))
        const args = a?.args ?? {}
        return {
          adopts: {
            ...p, circle: a?.circle, kind: args.kind, legal: args.wording, friendly: args.friendly, until: args.until,
            replaces: args.replaces, protected: args.protected, takes: args.takes,
          },
        }
      }
      return e.op === 'motion:policy:end' ? { ends: p } : null
    }
    const policies = policy.replay(log, registers, (c) => (currencies.includes(c) ? exponent(c) : null))
    const receipts = receipt.replay(log)
    const rebills = rebill.replay(log)
    const postings = expenseTransaction.replay(log)
    const billPostings = billTransaction.replay(log)
    const invoicePostings = invoiceTransaction.replay(log)
    const payslipPostings = payslipTransaction.replay(log)
    const distributionPostings = returnsTransaction.replay(log)
    const capitals = capital.replay(log, base)
    const carries = carry.replay(log)
    const plans = instalments.replay(log, base)
    const credits = credit.replay(log, base)
    const replaced = membershipMotion.replay(log)
    const readings = documentMembership.replay(log)
    const minutes = documentMeeting.replay(log)
    const marks = meetingMembership.replay(log)
    const tablings = meetingMotion.replay(log)
    const adoptions = documentMotion.replay(log)
    const candidacies = employmentMembership.replay(log)
    const approvals = motionReturns.replay(log)
    const grants = circlePolicy.replay(log, (m, n) => {
      const a = motions.actions.get(motion.acted({ motion: m, n }))
      const args = a?.args ?? {}
      const text = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v))
      return a && a.kind === 'policy'
        ? { circle: a.circle, kind: String(args.kind), marks: circlePolicy.marks(String(args.wording ?? '')), until: text(args.until), replaces: text(args.replaces) }
        : null
    })
    const filings = projectTask.replay(log)
    const bookings = projectTimesheet.replay(log)
    const timed = payslipTimesheet.replay(log)
    const assignments = membershipTask.replay(log)
    const billings = contactInvoice.replay(log)
    const commissions = contactProject.replay(log)
    const charges = invoiceProject.replay(log)
    const budgets = membershipProject.replay(log, base)
    const differ = [
      ...(await circleAgainst(fold, structure)),
      ...(await against(fold, expenses)),
      ...(await billAgainst(fold, bills)),
      ...(await membershipAgainst(fold, memberships)),
      ...(await taskAgainst(fold, tasks)),
      ...(await meetingAgainst(fold, meetings)),
      ...(await invoiceAgainst(fold, invoices)),
      ...(await timesheetAgainst(fold, timesheets)),
      ...(await payslipAgainst(fold, runs)),
      ...(await contactAgainst(fold, contacts)),
      ...(await documentAgainst(fold, documents)),
      ...(await projectAgainst(fold, projects)),
      ...(await employmentAgainst(fold, workers)),
      ...(await motionAgainst(fold, motions)),
      ...(await accountAgainst(fold, accounts)),
      ...(await returnsAgainst(fold, distributions)),
      ...(await transactionAgainst(fold, journal)),
      ...(await fileAgainst(fold, files)),
      ...(await importAgainst(fold, imports)),
      ...(await reportAgainst(fold, reports)),
      ...(await fieldAgainst(fold, fields)),
      ...(await blobAgainst(fold, blobs)),
      ...(await personAgainst(fold, people)),
      ...(await policyAgainst(fold, policies)),
      ...(await receiptAgainst(fold, receipts)),
      ...(await rebillAgainst(fold, rebills)),
      ...(await postingAgainst(fold, postings)),
      ...(await billPostingAgainst(fold, billPostings)),
      ...(await invoicePostingAgainst(fold, invoicePostings)),
      ...(await payslipPostingAgainst(fold, payslipPostings)),
      ...(await distributionPostingAgainst(fold, distributionPostings)),
      ...(await capitalAgainst(fold, capitals)),
      ...(await carryAgainst(fold, carries)),
      ...(await instalmentsAgainst(fold, plans)),
      ...(await creditAgainst(fold, credits)),
      ...(await replacedAgainst(fold, replaced)),
      ...(await readingAgainst(fold, readings)),
      ...(await keptAgainst(fold, minutes)),
      ...(await markAgainst(fold, marks)),
      ...(await tablingAgainst(fold, tablings)),
      ...(await adoptionAgainst(fold, adoptions)),
      ...(await candidacyAgainst(fold, candidacies)),
      ...(await approvalAgainst(fold, approvals)),
      ...(await mandateAgainst(fold, grants)),
      ...(await filingAgainst(fold, filings)),
      ...(await bookingAgainst(fold, bookings)),
      ...(await minutesAgainst(fold, timed)),
      ...(await assignmentAgainst(fold, assignments)),
      ...(await billingAgainst(fold, billings)),
      ...(await commissionAgainst(fold, commissions)),
      ...(await chargeAgainst(fold, charges)),
      ...(await membershipProjectAgainst(fold, budgets)),
    ]
    return { circles: structure.circles.size, roles: structure.roles.size, seats: structure.members.size + structure.tenures.size, expenses: expenses.size, bills: bills.size, memberships: memberships.size, tasks: tasks.size, meetings: meetings.size, agenda: [...meetings.values()].reduce((n, m) => n + m.agenda.length, 0), invoices: invoices.size, entries: timesheets.entries.size, months: timesheets.months.size, runs: runs.size, contacts: contacts.size, documents: documents.documents.size, projects: projects.size, workers: workers.size, motions: motions.motions.size, accounts: accounts.accounts.size, distributions: distributions.distributions.size, journal: journal.entries.size, files: files.size, imports: imports.size, reports: reports.size, fields: fields.fields.size, fills: fields.values.size, blobs: blobs.blobs.size, attachments: blobs.attachments.size, people: people.people.size, devices: people.devices.size, policies: policies.policies.size, receipts: receipts.size, rebills: rebills.size, postings: postings.size, billPostings: billPostings.size, invoicePostings: invoicePostings.size, payslipPostings: payslipPostings.size, distributionPostings: distributionPostings.size, capital: capitals.subscriptions.size + capitals.paid.size + capitals.draws.size + capitals.repayments.size + capitals.withdrawals.size, carries: carries.size, instalments: plans.plans.size + plans.withheld.size + plans.paid.size, credits: credits.size, replaced: replaced.size, readings: readings.size, minutes: minutes.size, marks: marks.size, tablings: tablings.size, adoptions: adoptions.size, candidacies: candidacies.size, approvals: approvals.size, mandates: grants.mandates.size, copies: grants.copies.size, filings: filings.size, bookings: bookings.size, timed: timed.size, assignments: assignments.size, billings: billings.size, commissions: commissions.size, charges: charges.size, shares: budgets.shares.size, placed: budgets.placed.size, differ }
  } finally {
    await Promise.allSettled([source.end(), fold.end()])
  }
}
