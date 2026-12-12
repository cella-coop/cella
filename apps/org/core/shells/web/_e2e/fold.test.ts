// Lanterne's year: from its seed of 24 October 2026, a year of writes
// through the handlers and the reactions the shell runs, every action the
// tree declares at least once but an install and a retire, since
// Lanterne installed every category at its founding and keeps them.
// People keep their profiles and devices, opt their figures into open
// books and are invited; the books take an import, invoices, bills, expenses, a
// payroll and the capital paid in, drawn on, repaid and withdrawn; the
// projects, each with a body, a thread and its project members, their tasks with theirs and
// their reactions, and time, the files, documents and meetings go
// on; a body is kept on a record of every other kind that has one;
// the assembly passes motions whose closes carry their effects, one
// adopting how its choices are counted, by which it then chooses among
// three proposals, one
// forgoing one, and one reinstating a member suspended; the 2025 and
// 2026 distributions are approved and the
// year's periods closed; a member erases her data; and a year after his
// hire, Bastien applies to join. The log then names every op `cella.fold`
// registers, and folds from its founding entry into a fresh database that
// matches it row for row; expense's state, evolved from the log by its
// model, matches that fold row for row; no entry of the year keeps a personal figure in
// plain beside its commitment. A personal column a later write cleared
// reads null on both sides. Run by `cella test e2e fold`; the runner folds it a
// second time after this scenario, so the same comparison applies to
// every other scenario too.
// tier: smoke
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import * as personApi from '@cella/org-person/api'
import * as circleApi from '@cella/org-circle/api'
import { acceptMember, eraseMember, inviteMember, linkMember, withdrawMember } from '@cella/org-membership/api'
import { apply, close, propose } from '@cella/org-graft-membership-motion/api'
import * as contactApi from '@cella/org-contact/api'
import * as motionApi from '@cella/org-motion/api'
import * as contactInvoiceApi from '@cella/org-graft-contact-invoice/api'
import * as contactProjectApi from '@cella/org-graft-contact-project/api'
import * as invoiceProjectApi from '@cella/org-graft-invoice-project/api'
import * as invoiceTransactionApi from '@cella/org-graft-invoice-transaction/api'
import * as invoiceApi from '@cella/org-invoice/api'
import * as transactionApi from '@cella/org-transaction/api'
import * as billApi from '@cella/org-bill/api'
import * as billTransactionApi from '@cella/org-graft-bill-transaction/api'
import * as expenseApi from '@cella/org-expense/api'
import * as expenseFileApi from '@cella/org-graft-expense-file/api'
import * as expenseTransactionApi from '@cella/org-graft-expense-transaction/api'
import * as expenseProjectApi from '@cella/org-graft-expense-project/api'
import * as projectApi from '@cella/org-project/api'
import * as membershipProjectApi from '@cella/org-graft-membership-project/api'
import * as taskApi from '@cella/org-task/api'
import * as fieldApi from '@cella/org-field/api'
import * as projectTaskApi from '@cella/org-graft-project-task/api'
import * as membershipTaskApi from '@cella/org-graft-membership-task/api'
import * as timesheetApi from '@cella/org-timesheet/api'
import { logEntry as bookEntry } from '@cella/org-graft-project-timesheet/api'
import * as employmentApi from '@cella/org-employment/api'
import * as fileApi from '@cella/org-file/api'
import * as blobApi from '@cella/org-blob/api'
import { merged } from '@cella/org-document/api'
import * as documentApi from '@cella/org-document/api'
import { createDoc, edits, order } from '@cella/org-body/models'
import * as documentMembershipApi from '@cella/org-graft-document-membership/api'
import * as meetingApi from '@cella/org-meeting/api'
import * as meetingMotionApi from '@cella/org-graft-meeting-motion/api'
import * as documentMeetingApi from '@cella/org-graft-document-meeting/api'
import * as meetingMembershipApi from '@cella/org-graft-meeting-membership/api'
import * as reportApi from '@cella/org-report/api'
import type { Save } from '@cella/org-report/models'
import type { Analytics } from '@cella/org-analytics'
import * as accountApi from '@cella/org-account/api'
import * as capitalApi from '@cella/org-graft-account-membership-transaction/api'
import * as instalmentsApi from '@cella/org-graft-account-membership-payslip-transaction/api'
import { generateRun } from '@cella/org-graft-payslip-timesheet/api'
import * as payslipTransactionApi from '@cella/org-graft-payslip-transaction/api'
import * as returnsApi from '@cella/org-returns/api'
import * as payslipApi from '@cella/org-payslip/api'
import * as importApi from '@cella/org-import/api'
import { add as coauthor, draft as draftProposal, postComment as discussProposal, publish, reactToComment as reactOnProposal, resolveComment as settleProposal, revise, saveBody as proposalBody, withdraw as withdrawProposal } from '@cella/org-proposal/api'
import { cast, consider } from '@cella/org-graft-motion-proposal/api'
import { type Deps, single } from '@cella/org-db'
import { fixture, generate as device, random, sha256, signer } from '@cella/org-sign'
import { evolved, folded, tables, unfold } from './fold.ts'
import { reading } from './port.ts'
import { reader, scope, sign } from './lanterne.ts'
import { reacting } from '../src/lib/server/slices.ts'
import { imported } from '../src/lib/server/feats/import.ts'

// Transaction's posting grafts' commands, each called with one item,
// answering its write's outcome.
const book = single(bookEntry)
const generate = single(generateRun)
const annul = single(invoiceTransactionApi.void)
const issue = single(invoiceTransactionApi.issue)
const payment = single(invoiceTransactionApi.payment)
const approveBill = single(billTransactionApi.approve)
const payBill = single(billTransactionApi.pay)
const approveExpense = single(expenseTransactionApi.approve)
const reimburse = single(expenseTransactionApi.reimburse)
const approveRun = single(payslipTransactionApi.approveRun)
const payRun = single(payslipTransactionApi.payRun)

// The capital grafts' commands, each called with one item, answering
// its write's outcome.
const draw = single(capitalApi.draw)
const payIn = single(capitalApi.payCapital)
const repay = single(capitalApi.repayCapital)
const spread = single(instalmentsApi.spreadCapital)

// Meeting's and its grafts' commands, each called with one item,
// answering its write's outcome.
const schedule = single(meetingApi.schedule)
const item = single(meetingApi.addItem)
const moveItem = single(meetingApi.moveItem)
const remove = single(meetingApi.removeItem)
const hold = single(meetingApi.hold)
const cancel = single(meetingApi.cancel)
const meetingBody = single(meetingApi.saveBody)
const table = single(meetingMotionApi.addItem)
const minute = single(documentMeetingApi.minute)
const mark = single(meetingMembershipApi.markAttendance)
const attended = single(meetingMembershipApi.recordAttendance)

// Person's commands, each called with one item, answering its write's outcome.
const enrol = single(personApi.enrolDevice)
const forget = single(personApi.forget)
const profile = single(personApi.profile)
const disclose = single(personApi.disclose)
const revoke = single(personApi.revokeDevice)

// Field's and blob's commands, each called with one item, answering its
// write's outcome.
const defineField = single(fieldApi.define)
const fill = single(fieldApi.fillValue)
const attach = single(blobApi.attachAttachment)

// Contact's commands, each called with one item, answering that write's outcome.
const archiveContact = single(contactApi.archive)
const eraseContact = single(contactApi.erase)
const contactBody = single(contactApi.saveBody)
const updateContact = single(contactApi.update)

// Employment's and report's commands, each called with one item,
// answering its write's outcome; a report's save handed the port.
const hire = single(employmentApi.hireWorker)
const reportBody = single(reportApi.saveBody)
const save = (port: Analytics, input: Save, deps: Deps) => single(reportApi.save, port)(input, deps)

// Timesheet's commands, each called with one item, answering its write's outcome.
const approveTime = single(timesheetApi.approvePeriod)
const correct = single(timesheetApi.correctEntry)
const logTime = single(timesheetApi.logEntry)
const timeBody = single(timesheetApi.saveBody)
const submitTime = single(timesheetApi.submitPeriod)

// Task's commands, each called with one item, answering its write's outcome.
const createTask = single(taskApi.create)
const move = single(taskApi.move)
const setTask = single(taskApi.set)
const complete = single(taskApi.complete)
const saveBody = single(taskApi.saveBody)
const postComment = single(taskApi.postComment)
const resolve = single(taskApi.resolveComment)
const react = single(taskApi.reactComment)

// Circle's layout commands, each called with one item, answering its
// write's outcome.
const arrange = single(circleApi.arrange)
const enable = single(circleApi.enable)
const hide = single(circleApi.hideItem)
const circleIcon = single(circleApi.icon)
const show = single(circleApi.show)
const saveView = single(circleApi.saveView)

// Membership's commands, each called with one item, answering its write's outcome.
const accept = single(acceptMember)
const erase = single(eraseMember)
const invite = single(inviteMember)
const link = single(linkMember)
const withdraw = single(withdrawMember)

// Document's commands, each called with one item, answering its write's outcome.
const adoptVersion = single(documentApi.adopt)
const comment = single(documentApi.comment)
const createDocument = single(documentApi.create)
const edit = single(documentApi.edit)
const version = single(documentApi.version)

// Expense's and motion's commands, each called with one item, answering its write's outcome.
const captureAlone = single(expenseApi.capture)
const refuse = single(expenseApi.refuse)
const expenseBody = single(expenseApi.saveBody)
const claim = single(expenseApi.submit)
const message = single(motionApi.postMessage)
const vote = single(motionApi.vote)
const castBallot = single(motionApi.castBallot)
// Account's commands, each called with one item, answering its write's outcome.
const open = single(accountApi.openPeriod)
const closePeriod = single(accountApi.closePeriod)
const saveBodyAccount = single(accountApi.saveBodyAccount)
const saveBodyPeriod = single(accountApi.saveBodyPeriod)
const accountTermsBody = single(accountApi.saveBodyTerms)
// Returns' commands, each called with one item, answering its write's outcome.
const approveSplit = single(returnsApi.approveDistribution)
const draft = single(returnsApi.draftDistribution)
const saveBodyDistribution = single(returnsApi.saveBodyDistribution)
const returnsTermsBody = single(returnsApi.saveBodyTerms)
const { nextPeriod } = accountApi
// File's and import's commands, each called with one item, answering its write's outcome.
const upload = single(fileApi.upload)
const fileBody = single(fileApi.saveBody)
const importBody = single(importApi.saveBody)

// Bill's and payslip's commands, each called with one item, answering its
// write's outcome.
const recordBill = single(billApi.record)
const billBody = single(billApi.saveBody)
const payslipBody = single(payslipApi.saveBody)

// Invoice's commands, each called with one item, answering its write's
// outcome.
const invoiceBody = single(invoiceApi.saveBody)
const send = single(invoiceApi.send)

// Project's commands, each called with one item, answering its write's outcome.
const createProject = single(projectApi.create)
const milestone = single(projectApi.addMilestone)
const reach = single(projectApi.completeMilestone)
const budget = single(projectApi.budget)
const archive = single(projectApi.archive)
const projectIcon = single(projectApi.icon)
const saveBrief = single(projectApi.saveBody)
const discussProject = single(projectApi.postComment)
const settleProject = single(projectApi.resolveComment)
const reactOnProject = single(projectApi.reactComment)

// Transaction's commands, each called with one item, answering its write's outcome.
const post = single(transactionApi.post)
const adjust = single(transactionApi.adjust)
const paySupplier = single(transactionApi.pay)
const entryBody = single(transactionApi.saveBody)

// The work grafts' commands, each called with one item, answering its
// write's outcome.
const clientOf = single(contactProjectApi.linkProject)
const charge = single(invoiceProjectApi.linkInvoice)
const rebill = single(expenseProjectApi.rebillExpense)
const place = single(membershipProjectApi.placeProject)
const share = single(membershipProjectApi.shareProject)
const fileTask = single(projectTaskApi.fileTask)
const assign = single(membershipTaskApi.assignTask)

// The finance and membership grafts' commands, each called with one item,
// answering its write's outcome.
const bill_to = single(contactInvoiceApi.linkBilling)
const capture = single(expenseFileApi.capture)
const receipt = single(expenseFileApi.attachExpense)
const read = single(documentMembershipApi.readVersion)

const db = process.env.PGDATABASE ?? 'cella'
const su = new pg.Client({ database: db })
let app: pg.Client | undefined

const camille = 'camille@lanterne.example'
const julien = 'julien@lanterne.example'
const hugo = 'hugo@lanterne.example'
const thomas = 'thomas@lanterne.example'
const yusuf = 'yusuf@lanterne.example'
const malik = 'malik@lanterne.example'
const amina = 'amina@lanterne.example'
const chloe = 'chloe@lanterne.example'
const sofia = 'sofia@lanterne.example'
const lea = 'lea@lanterne.example'
const ines = 'ines@lanterne.example'
const paul = 'paul@lanterne.example'
const nadia = 'nadia@lanterne.example'
const yara = 'yara@lanterne.example'
const bastien = 'bastien@lanterne.example'
// Each signs from the laptop their invitation or hire enrols.
const newcomers = [ines, nadia, yara, bastien]

async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(db)} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ database: db, user: 'cella_app' })
  await app.connect()
}

const as = (actor: string): Deps =>
  reacting({ db: reader(app as pg.Client, actor), actor, sign: newcomers.includes(actor) ? signer(scope, actor, fixture(actor, 'laptop')) : sign(actor) })
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? out.reason ?? '' : '')
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}
const pdf = (text: string) => ({ name: `${text.replace(/\W+/g, '-')}.pdf`, type: 'application/pdf', bytes: new TextEncoder().encode(`%PDF-1.4\n% ${text}\n%%EOF\n`) })
const sample = async (name: string) => {
  const { readFileSync } = await import('node:fs')
  return new Uint8Array(readFileSync(new URL(`../../../../fixtures/lanterne/import/${name}`, import.meta.url)))
}

type Action = { kind: string; args: Record<string, string | number> }
// A motion of `circle` that every member on its roll consents to, closed
// on its deadline by Camille, the close carrying what it decides: its id.
const motions = new Map<string, string>()
async function proposed(name: string, circle: string, title: string, actions: Action[], deadline: string) {
  const { motion } = settled(await propose({ circle, title, procedure: 'consent', deadline, body: '', actions }, as(camille))) as { motion: string }
  for (const { member } of await all<{ member: string }>(
    `SELECT r.member FROM motion.roll r JOIN membership.member m ON m.address = r.member WHERE r.motion = $1 AND m.status = 'active'`,
    [motion],
  )) {
    settled(await vote({ motion, member, stance: 'consent' }, as(member)))
  }
  motions.set(name, motion)
  return motion
}
const closed = async (name: string) => settled(await close({ motion: motions.get(name) ?? '' }, as(camille)))

const capitalRule = (minimum: number) =>
  `A share is worth {account_share: 50 € | more is stricter}. Each associate subscribes at least {account_minimum: ${minimum} | more is stricter} shares, ` +
  'and may pay them in at most {account_instalments: 10 | less is stricter} monthly instalments. An associate who leaves is repaid their shares ' +
  'at their nominal value from {account_delay: 12 | more is stricter} months after the exit, in {account_repayments: 3 | more is stricter} yearly repayments'
const workRule =
  'The work share is divided among the workers {returns_salary: 60 % | more is stricter} in proportion to pay, ' +
  '{returns_hours: 40 % | more is stricter} to time worked and {returns_equal: 0 % | more is stricter} in equal parts. ' +
  "{returns_capital: 50 % | more is stricter} of each associate's part is employed in shares of the capital, and the capital earns " +
  'interest of at most {returns_interest: 3.5 % | less is stricter} a year'

let started = 0
let head = 0

before(async () => {
  await su.connect()
  await on('2026-10-24')
  started = performance.now()
})

after(async () => {
  await app?.end()
  await su.end()
})

test('24 October: people keep their profiles and devices, Inès opts her figures into open books, Nadia and Yara are invited, and the books take October\'s FEC', async () => {
  settled(await profile({ person: hugo, phone: '+33 6 00 00 00 03' }, as(hugo)))
  // Inès, who had no vote on open books' rule, opts her own figures in.
  settled(await disclose({ person: ines, discloses: true }, as(ines)))
  const phone = await device(chloe)
  settled(await enrol({ address: chloe, label: 'phone', key: phone.key, alg: 'ed25519' }, as(chloe)))
  settled(await revoke({ key: phone.key }, as(chloe)))
  const secret = random()
  settled(await invite({ address: nadia, name: 'Nadia Benali', link: await sha256(secret) }, as(thomas)))
  settled(await accept({ member: nadia, secret, key: (await fixture(nadia, 'laptop')).key, label: 'laptop' }, as(nadia)))
  settled(await invite({ address: yara, name: 'Yara Haddad' }, as(thomas)))
  settled(await link({ member: yara, link: await sha256(random()) }, as(thomas)))
  for (const [kind, name, by] of [
    ['fec', 'fec-2026-10.txt', julien],
    ['contacts', 'contacts.csv', camille],
    ['projects', 'projects.csv', camille],
    ['tasks', 'tasks.csv', camille],
  ]) {
    const { done } = await imported(as(by), kind, name, await sample(name), false)
    assert.equal(done.state, 'settled', `${kind}: ${done.reason ?? ''}`)
  }
})

test('24 October: contacts are kept, archived and erased, and the work goes on: a project, its milestones, its body and a thread, tasks, a body and a thread, time and files', async () => {
  settled(await updateContact({ id: 'nuvola', fields: { tags: ['renews in January'] } }, as(chloe)))
  settled(await archiveContact({ id: 'velo' }, as(camille)))
  settled(await eraseContact({ id: 'halles-roux' }, as(camille)))
  const { project } = settled(await createProject({ title: 'Terres d\'Oc, label refresh', circle: 'brand', summary: 'A new label range' }, as(hugo))) as { project: string }
  // Hugo, Brand's lead, who arranges its features, enables proposals
  // there, of which Brand holds none yet.
  settled(await enable({ circle: 'brand', feature: 'proposal', enabled: true }, as(hugo)))
  settled(await clientOf({ project, contact: 'terres' }, as(hugo)))
  settled(await budget({ project, amount: 8_000_00 }, as(hugo)))
  settled(await share({ project, member: sofia, amount: 2_000_00 }, as(hugo)))
  settled(await place({ project, lead: hugo, members: [sofia] }, as(hugo)))
  settled(await milestone({ project, title: 'Proofs approved', due: '2026-11-20' }, as(hugo)))
  settled(await reach({ project, n: 1 }, as(hugo)))
  settled(await projectIcon({ project, icon: 'palette' }, as(hugo)))
  const brief = createDoc()
  edits.paste(brief, undefined, 0, [{ type: 'paragraph', runs: [{ text: 'Three labels, one vine, printed by Imprimerie Sud' }], children: [] }])
  brief.commit()
  settled(await saveBrief({ project, snapshot: brief.export({ mode: 'snapshot' }), base: '', contributors: [hugo] }, as(hugo)))
  const { comment: ask } = settled(await discussProject({ project, parent: null, text: `@[${sofia}] can the vine be redrawn by the 6th?` }, as(hugo))) as { comment: number }
  settled(await discussProject({ project, parent: ask, text: 'Yes, by the 6th.' }, as(sofia)))
  settled(await settleProject({ comment: ask, resolved: true }, as(hugo)))
  settled(await reactOnProject({ comment: ask, emoji: '👍', on: true }, as(sofia)))
  const { task } = settled(await createTask({ title: 'Redraw the vine', priority: 'high', due: '2026-11-06' }, as(sofia))) as { task: string }
  settled(await fileTask({ task, project }, as(hugo)))
  settled(await assign({ task, member: sofia }, as(hugo)))
  settled(await move({ task, status: 'active' }, as(sofia)))
  settled(await setTask({ task, priority: 'urgent', due: '2026-11-05' }, as(sofia)))
  const notes = createDoc()
  edits.paste(notes, undefined, 0, [{ type: 'todo', checked: false, runs: [{ text: 'Send the redrawn vine to the printer' }], children: [] }])
  notes.commit()
  settled(await saveBody({ task, snapshot: notes.export({ mode: 'snapshot' }), base: '', contributors: [sofia] }, as(sofia)))
  settled(await complete({ task }, as(sofia)))
  const { comment: root } = settled(await postComment({ task, parent: null, text: `@[${hugo}] the vine is redrawn: does it print?` }, as(sofia))) as { comment: number }
  settled(await postComment({ task, parent: root, text: 'It prints well.' }, as(hugo)))
  settled(await resolve({ comment: root, resolved: true }, as(sofia)))
  settled(await react({ comment: root, emoji: '👍', on: true }, as(hugo)))
  settled(await react({ comment: root, emoji: '🎉', on: true }, as(sofia)))
  settled(await react({ comment: root, emoji: '🎉', on: false }, as(sofia)))
  const { entry } = settled(await logTime({ member: thomas, day: '2026-10-23', minutes: 90, billable: true, note: 'Proofs for the Halles shop' }, as(thomas))) as { entry: string }
  settled(await correct({ entry, minutes: 60 }, as(thomas)))
  settled(await book({ member: sofia, day: '2026-10-23', minutes: 120, billable: true, project }, as(sofia)))
  settled(await upload({ class: 'none', subject: null, ...pdf('reglement interieur v3') }, as(thomas)))
  settled(await attach({ record: `members/${camille}`, file: pdf('rib') }, as(camille)))
  settled(await attach({ record: `workers/${ines}`, file: pdf('avenant 1') }, as(camille)))
  settled(await archive({ project: 'clairval-site' }, as(camille)))
  motions.set('project', project)
})

test('24 October: an invoice is issued, billed, sent, charged, paid and another voided; an entry posted and corrected, a supplier paid; a bill and expenses run their course', async () => {
  const project = motions.get('project') ?? ''
  const lines = [{ description: 'Label redraw, days', quantity: '2', unit_price: 520_00, vat_rate: 2000 }]
  const { invoice } = settled(await issue({ series: 'F-2026', bill_to: 'Terres d\'Oc', bill_address: '2 place du Marché\n34000 Montpellier', label: 'Label refresh', lines }, as(julien))) as { invoice: string }
  settled(await bill_to({ invoice, contact: 'terres' }, as(julien)))
  settled(await send({ invoice }, as(julien)))
  settled(await charge({ invoice, project }, as(julien)))
  settled(await payment({ invoice, at: '2026-10-24', amount: 1248_00, reference: 'VIR-TERRES-1024' }, as(julien)))
  const wrong = settled(await issue({ series: 'F-2026', bill_to: 'Atelier Ondine', bill_address: '11 rue Kléber\n93100 Montreuil', label: 'Shop upkeep', lines }, as(julien))) as { invoice: string }
  settled(await annul({ invoice: wrong.invoice, reason: 'issued to the wrong client' }, as(julien)))
  const posted = settled(await post({ date: '2026-10-24', label: 'Supplies, October', lines: [{ account: '606', side: 'debit', cents: 12_00 }, { account: '401', side: 'credit', cents: 12_00 }] }, as(julien))) as { entry: string }
  settled(await adjust({ corrects: posted.entry, base: null, entry: { date: '2026-10-24', label: `Supplies, October, corrected (${posted.entry})`, lines: [{ account: '401', side: 'debit', cents: 2_00 }, { account: '606', side: 'credit', cents: 2_00 }] } }, as(julien)))
  settled(await paySupplier({ date: '2026-10-24', label: 'Paper for the proofs', cents: 80_00 }, as(julien)))
  const { bill } = settled(await recordBill({
    supplier: 'Logiciels Vauban',
    reference: 'LV-26-0412',
    issued: '2026-10-22',
    label: 'Design licences, October',
    category: '626',
    lines: [{ description: 'Layout seat, a month', quantity: '3', unit_price: 59_99, vat_rate: 2000 }],
  }, as(julien))) as { bill: string }
  settled(await approveBill({ bill }, as(camille)))
  settled(await payBill({ bill }, as(julien)))
  const train = settled(await capture({ member: thomas, day: '2026-10-23', label: 'Train to Clairval', category: '6251', net: 78_55, vat: 7_85, receipt: null, file: { class: 'expense-receipt', subject: thomas, ...pdf('sncf 1023') } }, as(thomas))) as { expense: string }
  settled(await claim({ expense: train.expense }, as(thomas)))
  settled(await approveExpense({ expense: train.expense }, as(camille)))
  settled(await reimburse({ expense: train.expense }, as(julien)))
  const ink = settled(await captureAlone({ member: sofia, day: '2026-10-23', label: 'Ink for the proofs', category: '606', net: 40_00, vat: 8_00, receipt: null }, as(sofia))) as { expense: string }
  settled(await receipt({ expense: ink.expense, file: { class: 'expense-receipt', subject: sofia, ...pdf('ink') } }, as(sofia)))
  settled(await claim({ expense: ink.expense }, as(sofia)))
  settled(await rebill({ expense: ink.expense, project }, as(sofia)))
  const taxi = settled(await captureAlone({ member: lea, day: '2026-10-23', label: 'Taxi, no receipt', category: '6251', net: 30_00, vat: null, receipt: null }, as(lea))) as { expense: string }
  settled(await claim({ expense: taxi.expense }, as(lea)))
  settled(await refuse({ expense: taxi.expense }, as(camille)))
})

test('24 October: documents are written, versioned, commented and read; a report is saved', async () => {
  const { document } = settled(await createDocument({ title: 'Studio handbook', circle: 'ag', blocks: [{ type: 'paragraph', runs: [{ text: 'How the studio works' }], children: [] }] }, as(camille))) as { document: string }
  const draft = await merged(app as pg.Client, document)
  const from = draft.version()
  const last = order(draft).at(-1)
  assert.ok(last, 'the handbook opens with a block')
  edits.after(draft, last.id, 'paragraph', {}, [{ text: 'The studio opens at nine.' }])
  draft.commit()
  settled(await edit({ document, update: draft.export({ mode: 'update', from }) }, as(camille)))
  const { version: saved } = settled(await version({ document }, as(camille))) as { version: string }
  settled(await comment({ version: saved, quote: 'opens at nine', text: 'Half past, in winter?' }, as(hugo)))
  settled(await read({ member: lea, version: saved }, as(lea)))
  motions.set('handbook', saved)
  const analytics = await reading(su, 47, '2026-10-24')
  try {
    const definition = { from: { e: 'expense.expenses' }, fields: ['e.id', 'e.circle'], order: ['e.id'] }
    settled(await save(analytics.analytics, { id: 'expenses-by-id', title: 'Expenses by id', caption: '', definition }, as(chloe)))
  } finally {
    analytics.analytics.close()
    analytics.stop()
  }
})

test('24 October: proposals are drafted, written together, revised, published and discussed, and one withdrawn', async () => {
  const text = (proposal: string, said: string) => {
    const doc = createDoc(5n)
    edits.paste(doc, undefined, 0, [{ type: 'paragraph', runs: [{ text: said }], children: [] }])
    return { proposal, snapshot: doc.export({ mode: 'snapshot' }), base: '', contributors: [] as string[] }
  }
  const hours = (settled(await draftProposal({ title: 'Core hours from ten to four' }, as(thomas))) as { proposal: string }).proposal
  settled(await coauthor({ proposal: hours, person: lea }, as(thomas)))
  settled(await proposalBody({ ...text(hours, 'Everyone is in the studio from ten to four.'), contributors: [lea, thomas] }, as(lea)))
  settled(await revise({ proposal: hours, note: 'First draft' }, as(thomas)))
  settled(await publish({ proposal: hours }, as(thomas)))
  const { comment: root } = settled(await discussProposal({ proposal: hours, parent: null, text: 'Ten is early for the night owls.' }, as(hugo))) as { comment: number }
  settled(await reactOnProposal({ comment: root, emoji: '👀', on: true }, as(lea)))
  settled(await settleProposal({ comment: root, resolved: true }, as(thomas)))
  const flexible = (settled(await draftProposal({ title: 'No core hours at all', circle: 'ag' }, as(sofia))) as { proposal: string }).proposal
  settled(await proposalBody(text(flexible, 'Each member keeps their own hours.'), as(sofia)))
  settled(await revise({ proposal: flexible, note: 'First draft' }, as(sofia)))
  settled(await publish({ proposal: flexible }, as(sofia)))
  const tossed = (settled(await draftProposal({ title: 'A studio dog' }, as(chloe))) as { proposal: string }).proposal
  settled(await withdrawProposal({ proposal: tossed }, as(chloe)))
  motions.set('hours', hours)
  motions.set('flexible', flexible)
})

test('24 October: the assembly and coordination put their motions, which are discussed and tabled at coordination\'s meeting', async () => {
  const adopts = (await one<{ policy: string }>(`SELECT policy FROM circle.mandate WHERE grantee = 'coordination' AND power = 'adopt-document'`)).policy
  const founding = (await one<{ policy: string }>(`SELECT policy FROM account.terms WHERE id = 'm-2021-001-43'`)).policy
  const returns = (await one<{ policy: string }>(`SELECT policy FROM returns.terms ORDER BY id LIMIT 1`)).policy
  const layout = (await one<{ f: string }>(`SELECT circle.features('ag') AS f`)).f
  settled(await show({ circle: 'web', group: 'organization', shown: true }, as(yusuf)))
  settled(await hide({ circle: 'web', item: 'meeting.meetings', hidden: true }, as(yusuf)))
  settled(await circleIcon({ circle: 'web', icon: 'rocket' }, as(yusuf)))
  settled(await saveView({ circle: 'web', collection: 'tasks', name: 'Web board', spec: { layout: 'board', by: 'priority' }, published: false }, as(yusuf)))
  await proposed('assembly', 'ag', 'Admit Nadia, create Design, amend Web and its roles, adopt the handbook and the new terms', [
    { kind: 'admit', args: { member: nadia, shares: 20 } },
    { kind: 'circle', args: { id: 'design', name: 'Design', purpose: 'product and service design' } },
    { kind: 'seat', args: { circle: 'design', member: sofia } },
    { kind: 'amend-circle', args: { circle: 'web', purpose: 'the studio\'s websites' } },
    { kind: 'arrange-features', args: { circle: 'ag', features: layout.replace('Membership:', 'Members:') } },
    { kind: 'show-group', args: { circle: 'web', group: 'books', shown: 'yes' } },
    { kind: 'hide-item', args: { circle: 'web', item: 'report.reports', hidden: 'yes' } },
    { kind: 'enable-feature', args: { circle: 'web', feature: 'bill', enabled: 'yes' } },
    { kind: 'policy', args: { kind: 'mandate', wording: 'The {role: manager} role holds {power: arrange-features}, to arrange the features of the {scope: ag} circle' } },
    { kind: 'role', args: { circle: 'web', name: 'Editor', duty: 'edits the studio\'s copy', holders: 1 } },
    { kind: 'seat', args: { circle: 'web', member: sofia, role: 'editor' } },
    { kind: 'amend-role', args: { role: 'print-buyer', duty: 'orders Brand\'s print and paper' } },
    { kind: 'policy', args: { kind: 'rule', wording: capitalRule(20), replaces: founding } },
    { kind: 'policy', args: { kind: 'rule', wording: workRule, from: '2027-01-01', replaces: returns } },
    { kind: 'policy', args: { kind: 'rule', wording: 'A motion weighing several proposals is counted by {choice_method: approval}' } },
    { kind: 'end', args: { policy: adopts } },
    { kind: 'adopt', args: { version: motions.get('handbook') ?? '' } },
    { kind: 'proposal', args: { revision: `${motions.get('hours')}@1` } },
  ], '2026-10-31')
  await proposed('finance', 'coordination', 'Finance sits in Brand', [{ kind: 'seat-role', args: { circle: 'brand', role: 'finance' } }], '2026-10-31')
  await proposed('exclusion', 'ag', 'Exclude Malik', [{ kind: 'exclude', args: { member: malik } }], '2026-11-07')
  settled(await message({ motion: motions.get('assembly') ?? '', member: yusuf, reply: null, body: 'Design needs its own circle.' }, as(yusuf)))
  const { meeting } = settled(await schedule({ circle: 'coordination', title: 'Coordination', day: '2026-10-24', time: '10:00', place: 'Studio' }, as(camille))) as { meeting: string }
  const items = []
  for (const [title, by] of [['Pipeline', camille], ['Staffing for November', yusuf]]) {
    items.push(settled(await item({ meeting, title, presenter: 'Camille', minutes: 15 }, as(by))) as { item: number })
  }
  settled(await table({ meeting, motion: motions.get('finance') ?? '', title: 'The finance motion', presenter: 'Camille', minutes: 10 }, as(camille)))
  settled(await moveItem({ meeting, item: items[1].item, to: 0 }, as(camille)))
  settled(await remove({ meeting, item: items[0].item }, as(camille)))
  settled(await mark({ meeting, member: yusuf, status: 'present' }, as(yusuf)))
  settled(await attended({ meeting, member: camille, status: 'present' }, as(malik)))
  settled(await hold({ meeting }, as(malik)))
  settled(await minute({ meeting }, as(malik)))
  const later = settled(await schedule({ circle: 'coordination', title: 'Coordination, moved', day: '2026-11-09', time: '10:00' }, as(camille))) as { meeting: string }
  settled(await cancel({ meeting: later.meeting }, as(camille)))
})

test('31 October: the closes carry Inès\'s and Nadia\'s admissions, their subscriptions, the new terms, Design, Web\'s purpose and Editor role, the print buyer\'s duty and the handbook; Inès spreads hers and Nadia pays hers in', async () => {
  await on('2026-10-31')
  settled(await close({ motion: 'm-2026-012' }, as(camille)))
  await closed('assembly')
  // Membership renamed Members keeps its id; the manager, granted the
  // power over the root, moves Contacts into it at once, and Yusuf hides
  // Web's Motions at once.
  const layout = (await one<{ f: string }>(`SELECT circle.features('ag') AS f`)).f
  assert.match(layout, /Members: returns.distributions/)
  settled(await arrange({ circle: 'ag', features: layout.replace(', contact.contacts;', ';').replace('Members: ', 'Members: contact.contacts, ') }, as(camille)))
  settled(await hide({ circle: 'web', item: 'motion.motions', hidden: true }, as(yusuf)))
  // The manager, arranging the root, defines a custom field on its tasks,
  // core field's, and fills it on one.
  const { task: labels } = settled(await createTask({ title: 'Count the labels', priority: 'normal' }, as(camille))) as { task: string }
  const { field } = settled(await defineField({ circle: 'ag', kind: 'tasks', name: 'Labels', type: 'number' }, as(camille))) as { field: string }
  settled(await fill({ record: `tasks/${labels}`, field, value: 1200 }, as(camille)))
  settled(await adoptVersion({ document: (motions.get('handbook') ?? '').split('@')[0], version: motions.get('handbook') ?? '', base: null, motion: motions.get('assembly') ?? '' }, as(camille)))
  await closed('finance')
  settled(await spread({ member: ines, instalments: 10 }, as(ines)))
  settled(await payIn({ member: nadia, cents: 1_000_00 }, as(julien)))
  await proposed('unseat', 'coordination', 'Finance leaves Brand', [{ kind: 'unseat-role', args: { circle: 'brand', role: 'finance' } }], '2026-11-07')
  await proposed('suspension', 'ag', 'Suspend Malik and Chloé, unseat Sofia from Design, and hide Circles in Web', [
    { kind: 'suspend', args: { member: malik } },
    { kind: 'suspend', args: { member: chloe } },
    { kind: 'unseat', args: { circle: 'design', member: sofia } },
    { kind: 'hide-item', args: { circle: 'web', item: 'circle.circles', hidden: 'yes' } },
  ], '2026-11-08')
})

test('2 November: the assembly chooses among three proposals by approval; October\'s time is approved and its pay run paid; Thomas draws on his account; the 2025 distribution is approved; Bastien is hired; October closes', async () => {
  await on('2026-11-02')
  // The assembly's choices are counted by approval from the day after it
  // adopted it: a choice weighs Sofia's open proposal and the fixture's
  // two open ones, each member on its roll approving, all of them the
  // training fund.
  const { motion: choice } = settled(await propose({ circle: 'ag', title: 'What we take up next', procedure: 'consent', deadline: '2026-11-07', body: '', actions: [{ kind: 'choice', args: {} }] }, as(camille))) as { motion: string }
  for (const p of [motions.get('flexible') ?? '', 'p-8', 'p-9']) {
    settled(await consider({ motion: choice, proposal: p, revision: 1 }, as(camille)))
  }
  for (const [i, { member }] of (await all<{ member: string }>(
    `SELECT r.member FROM motion.roll r JOIN membership.member m ON m.address = r.member WHERE r.motion = $1 AND m.status = 'active' ORDER BY r.member`,
    [choice],
  )).entries()) {
    settled(await cast({ motion: choice, member, marks: i % 3 ? { 'p-8': 1 } : { 'p-8': 1, 'p-9': 1 } }, as(member)))
  }
  motions.set('choice', choice)
  // A motion of two options, each member on its roll ranking them and
  // none of these, which gives their stance.
  const { motion: where } = settled(
    await propose({ circle: 'ag', title: 'Where the tool library goes', deadline: '2026-11-07', body: '', options: [{ text: 'The back room' }, { text: 'The yard shed' }], actions: [] }, as(camille)),
  ) as { motion: string }
  for (const [i, { member }] of (await all<{ member: string }>(
    `SELECT r.member FROM motion.roll r JOIN membership.member m ON m.address = r.member WHERE r.motion = $1 AND m.status = 'active' ORDER BY r.member`,
    [where],
  )).entries()) {
    settled(await castBallot({ motion: where, member, ranks: i % 2 ? { 1: 1, 2: 2, none: 3 } : { 2: 1, none: 2, 1: 3 } }, as(member)))
  }
  for (const { member, circle, submitted } of await all<{ member: string; circle: string; submitted: string | null }>(
    `SELECT p.member, p.circle, p.submitted FROM timesheet.period p WHERE p.month = '2026-10' AND p.member IN (SELECT member FROM payslip.salary WHERE "from" <= '2026-10-01') ORDER BY p.member, p.circle`,
  )) {
    if (!submitted) settled(await submitTime({ member, month: '2026-10', circle }, as(member)))
    settled(await approveTime({ member, month: '2026-10', circle }, as(member === camille ? julien : camille)))
  }
  settled(await generate({ month: '2026-10' }, as(julien)))
  settled(await approveRun({ month: '2026-10' }, as(camille)))
  settled(await payRun({ month: '2026-10' }, as(julien)))
  settled(await draw({ member: thomas, cents: 300_00 }, as(thomas)))
  settled(await approveSplit({ distribution: '2025', motion: 'm-2026-006' }, as(camille)))
  const laptop = await fixture(bastien, 'laptop')
  settled(await hire({ worker: bastien, name: 'Bastien Roux', job: 'apprentice developer', contract: 'apprenticeship', start: '2026-11-02', until: '2028-08-31', minutes: 35 * 60, key: laptop.key, label: 'laptop' }, as(camille)))
  settled(await open(await nextPeriod(app as pg.Client), as(julien)))
  settled(await closePeriod({ month: '2026-10' }, as(julien)))
})

test('3 November: Camille keeps a body on a record of every other kind that has one, closed, approved and distributed ones among them', async () => {
  await on('2026-11-03')
  const first = async (sql: string) => (await one<{ id: string }>(sql)).id
  const note = (text: string) => {
    const doc = createDoc()
    edits.paste(doc, undefined, 0, [{ type: 'paragraph', runs: [{ text }], children: [] }])
    doc.commit()
    return { snapshot: doc.export({ mode: 'snapshot' }), base: '', contributors: [camille] }
  }
  const by = as(camille)
  settled(await saveBodyAccount({ account: await first(`SELECT code AS id FROM account.account WHERE code = '512'`), ...note('The current account at the Crédit Coopératif') }, by))
  settled(await saveBodyPeriod({ period: '2026-10', ...note('October closed with the pay run paid') }, by))
  settled(await accountTermsBody({ terms: await first('SELECT id FROM account.terms ORDER BY id LIMIT 1'), ...note('Why the accounts bear no interest') }, by))
  settled(await billBody({ bill: await first('SELECT id FROM bill.bill ORDER BY id LIMIT 1'), ...note('Paid by transfer on approval') }, by))
  // The seed's contacts carry their notes, so this save merges the body
  // it replaces, named by its hash, as a meeting's does below.
  const kept = await one<{ id: string; base: string }>(`SELECT id, encode(sha256(body), 'hex') AS base FROM contact.contact WHERE kind = 'company' ORDER BY id LIMIT 1`)
  settled(await contactBody({ contact: kept.id, ...note('Prefers proofs by post'), base: kept.base }, by))
  settled(await expenseBody({ expense: await first('SELECT id FROM expense.expense ORDER BY id LIMIT 1'), ...note('The train was the cheapest fare') }, by))
  settled(await fileBody({ file: await first('SELECT id FROM file.file ORDER BY id LIMIT 1'), ...note('Kept for the auditors') }, by))
  settled(await importBody({ import: await first('SELECT id FROM import.run ORDER BY id LIMIT 1'), ...note('October’s FEC, as the bank sent it') }, by))
  settled(await invoiceBody({ invoice: await first('SELECT id FROM invoice.invoice ORDER BY id LIMIT 1'), ...note('Paid on time') }, by))
  // The seed's meetings carry their notes, so this save merges the body
  // it replaces, named by its hash.
  const held = await one<{ id: string; base: string }>(`SELECT id, encode(sha256(body), 'hex') AS base FROM meeting.meeting ORDER BY id LIMIT 1`)
  settled(await meetingBody({ meeting: held.id, ...note('Coffee from the corner shop'), base: held.base }, by))
  settled(await saveBodyDistribution({ distribution: '2025', ...note('Approved as the assembly moved it') }, by))
  settled(await returnsTermsBody({ terms: await first('SELECT id FROM returns.terms ORDER BY id LIMIT 1'), ...note('Why pay alone weighs') }, by))
  settled(await payslipBody({ payslip: await first(`SELECT id FROM payslip.payslip WHERE month = '2026-10' AND member = '${camille}'`), ...note('Overtime agreed with the circle') }, by))
  settled(await reportBody({ report: await first('SELECT id FROM report.report ORDER BY id LIMIT 1'), ...note('Read at the assembly') }, by))
  settled(await timeBody({ timesheet: await first(`SELECT id::text AS id FROM timesheet.entry WHERE member = '${camille}' ORDER BY id LIMIT 1`), ...note('The Halles shop’s proofs') }, by))
  settled(await entryBody({ transaction: await first('SELECT id FROM transaction.entry ORDER BY id LIMIT 1'), ...note('Supplies, as the receipt shows') }, by))
})

test('November: Malik is excluded, his capital frozen and withdrawn; the motion suspending him forgoes it, suspends Chloé and unseats Sofia from Design; Amina withdraws with her capital; Paul is repaid', async () => {
  await on('2026-11-07')
  await closed('choice')
  assert.deepEqual(await one('SELECT state FROM proposal.proposal WHERE id = $1', ['p-8']), { state: 'adopted' }, 'the choice adopts the training fund, approved by all')
  await closed('exclusion')
  await closed('unseat')
  await on('2026-11-08')
  const before = Number((await one<{ n: string }>('SELECT n FROM cella.head')).n)
  await closed('suspension')
  const carried = await all<{ op: string; settled: boolean }>('SELECT op, settled FROM cella.log WHERE n > $1 ORDER BY n', [before])
  assert.deepEqual(carried.map((e) => [e.op, e.settled]), [
    ['motion:motion:close', true],
    ['membership:member:suspend', false],
    ['membership:member:suspend', true],
    ['circle:seat:remove', true],
    ['circle:circle:hide-item', true],
  ], 'the close stands, forgoing the suspension of a member excluded since')
  await on('2026-11-09')
  settled(await withdraw({ member: amina }, as(amina)))
  await on('2026-11-30')
  settled(await repay({ member: paul, n: 1 }, as(julien)))
})

test('January: the year\'s periods close, the 2026 split is drafted, moved and approved, and the credits follow; Chloé is reinstated; Amina erases her data and Hugo his profile\'s', async () => {
  await on('2026-12-01')
  settled(await open({ month: '2027-01' }, as(julien)))
  await on('2027-01-15')
  for (const { month } of await all<{ month: string }>(`SELECT month FROM account.period WHERE month < '2027' AND closed IS NULL ORDER BY month`)) {
    settled(await closePeriod({ month }, as(julien)))
  }
  settled(await draft({ year: 2026, surplus: 50_000_00, work: 45_00, legal: 15_00, development: 39_50, interest: 50 }, as(julien)))
  await proposed('split', 'ag', 'Approve the 2026 distribution', [{ kind: 'distribution', args: { distribution: '2026' } }], '2027-01-29')
  await proposed('reinstatement', 'ag', 'Reinstate Chloé', [{ kind: 'reinstate', args: { member: chloe } }], '2027-01-29')
  await on('2027-01-29')
  await closed('split')
  settled(await approveSplit({ distribution: '2026', motion: motions.get('split') ?? '' }, as(camille)))
  await closed('reinstatement')
  assert.equal((await one<{ status: string }>('SELECT status FROM membership.member WHERE address = $1', [chloe])).status, 'active', 'the close reinstates Chloé')
  settled(await erase({ member: amina }, as(amina)))
  settled(await forget({ person: hugo }, as(hugo)))
})

test('a year after his hire, Bastien applies by his right, and his candidacy opens', async () => {
  await on('2027-11-02')
  settled(await apply({ member: bastien, shares: 20, deadline: '2027-11-16', body: 'I have worked with the coop for a year and ask to join.' }, as(bastien)))
  head = Number((await one<{ n: string }>('SELECT n FROM cella.head')).n)
  console.log(`# the year wrote ${head - 1} entries in ${((performance.now() - started) / 1000).toFixed(1)}s`)
})

test('an entry is read item by item: a call of several by its applied items in the call\'s order, a refused one by none, and a call of one by its payload, but the versions the notary stamped on it', async () => {
  const items = async (form: unknown) => (await all<{ item: unknown }>('SELECT x AS item FROM cella.items($1::jsonb) x', [JSON.stringify(form)])).map((r) => r.item)
  const call = { $call: [{ task: 't-2' }, { $refused: { reason: 'the task is closed', fix: 'reopen it' } }, { task: 't-1' }] }
  assert.deepEqual(await items(call), [{ task: 't-2' }, { task: 't-1' }])
  assert.deepEqual(await items({ task: 't-1', refs: [] }), [{ task: 't-1', refs: [] }])
  assert.deepEqual(await items({ task: 't-1', $v: { created: 1 } }), [{ task: 't-1' }], 'a call of one is read without its versions')
})

test('no entry the year writes carries a personal figure in plain beside its commitment', async () => {
  // Each figure a commitment of the entry opens to, and every number its
  // payload keeps in plain, outside its commitments.
  const figures = (form: unknown, open: unknown, into: Set<number>) => {
    if (form && typeof form === 'object' && '$commit' in form) {
      if (typeof open === 'number') into.add(open)
    } else if (form && typeof form === 'object') {
      for (const [k, v] of Object.entries(form)) figures(v, (open as Record<string, unknown> | null)?.[k], into)
    }
    return into
  }
  const plain = (form: unknown, into: Set<number>) => {
    if (typeof form === 'number') into.add(form)
    else if (form && typeof form === 'object' && !('$commit' in form)) for (const v of Object.values(form)) plain(v, into)
    return into
  }
  const found: string[] = []
  for (const e of await all<{ n: string; op: string; form: unknown; open: unknown }>(
    'SELECT n, op, form, cella.opened(n) AS open FROM cella.log WHERE n > 1 AND settled ORDER BY n',
  )) {
    const shown = plain(e.form, new Set())
    for (const figure of figures(e.form, e.open, new Set())) {
      if (shown.has(figure)) found.push(`${e.op} (entry ${e.n}) keeps ${figure} in plain beside its commitment`)
    }
  }
  assert.deepEqual(found, [])
})

test('its log names every op cella.fold registers but the install, the retire and the old name of an op renamed, and folds from its founding into a fresh scope, every state table exactly', async () => {
  const { rows: [first] } = await su.query<{ op: string }>('SELECT op FROM cella.log WHERE n = 1')
  assert.equal(first.op, 'membership-motion:scope:found')
  // Lanterne installed every category at its founding, so the year has no
  // feat left to install, and keeps them, so none to retire: an install's
  // fold and a retire's are founding's, on a fresh scope. Nor does it
  // write membership-project:project:crew, place's name before its
  // rename, which no command writes now and which folds only the entries
  // a log already holds of it, as membership-project's folds test holds.
  // The year brings no agent in, so it has none whose mandate it grants,
  // renews or revokes, or whose device it enrols or revokes: the add's
  // fold is held by circle-person's own test, which folds every add back
  // (`_tests/agent.test.ts`), the mandate's by the same, which folds every
  // mandate entry back (`_tests/mandate.test.ts`), and the device's by
  // person's, which folds an enrolment and a revocation
  // (`_tests/folds.test.ts`). No motion of the year grants or ends
  // support: the scenario `support` folds its entries back, as every
  // scenario's log is.
  const missed = await all<{ op: string }>(
    `SELECT DISTINCT op FROM cella.fold
     WHERE op NOT IN ('circle:circle:install', 'circle:circle:retire', 'membership-project:project:crew', 'circle-person:agent:add',
       'circle-person:mandate:grant', 'circle-person:mandate:renew', 'circle-person:mandate:revoke',
       'circle-person:device:enrol', 'circle-person:device:unenrol', 'circle-person:support:grant', 'circle-person:support:end')
     EXCEPT SELECT op FROM cella.log WHERE settled ORDER BY op`,
  )
  assert.deepEqual(missed.map((r) => r.op), [], 'the year writes every action the tree declares but the install and the retire, which its founding left nothing to, an agent\'s add, mandate and device, since the year brings no agent in, and support, which no motion of the year grants')
  try {
    const t = performance.now()
    assert.match(folded(db), /matches .* row for row, state [0-9a-f]+/)
    console.log(`# folded ${head} entries in ${((performance.now() - t) / 1000).toFixed(1)}s`)
    const [actual, rebuilt] = await Promise.all([tables(db), tables(`${db}_fold`)])
    assert.ok(Object.keys(actual).length > 0, 'the comparison covers state tables')
    assert.deepEqual(rebuilt, actual)
    const replayed = await evolved(db)
    assert.ok(replayed.expenses > 0, 'the year evolves its expenses')
    assert.deepEqual(replayed.differ, [], 'expense\'s state, evolved from the log by its model, matches its fold row for row')
  } finally {
    await unfold(db)
  }
})

test('Léa gives her email and clears it, and the state hash reads it as null in her scope and in its fold', async () => {
  await on('2027-11-02')
  const email = async (on: string) => {
    const c = new pg.Client({ database: on })
    await c.connect()
    try {
      const { rows } = await c.query<{ r: string }>(`SELECT r FROM cella.state_rows(ARRAY['person']) WHERE tab = 'person.person'`)
      const row = rows.map((x) => JSON.parse(x.r)).find((x) => x.address === lea)
      return row?.email
    } finally {
      await c.end()
    }
  }
  try {
    for (const given of ['lea@bernard.example', null]) {
      settled(await profile({ person: lea, email: given }, as(lea)))
    }
    assert.equal((await su.query('SELECT email FROM person.person WHERE address = $1', [lea])).rows[0].email, null)
    assert.ok((await su.query(`SELECT FROM vault.secret WHERE field = 'person.person.email' AND subject = $1`, [lea])).rowCount, 'the vault keeps the email given before')
    assert.match(folded(db), /matches .* row for row, state [0-9a-f]+/)
    assert.equal(await email(db), null)
    assert.equal(await email(`${db}_fold`), null)
  } finally {
    await unfold(db)
  }
})
