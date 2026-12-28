// fixture check: a mock coop is consistent. Every journal entry balances,
// every surplus distribution splits the whole surplus, every link a graft holds
// resolves, every billing names a client, every device and every
// membership and employment is a person's,
// every vote and seat a member's, every record's owning circle one the
// coop has, the books agree with the invoices,
// every document version is an outline of blocks the document model
// takes, whose embeds name what exists and whose comments quote text one of
// its blocks holds, and the coop is rich enough to show every feature,
// every circle a slice of its own (`fixture/rich.mjs`), and every circle
// enables each feature it holds records of (`fixture/enabled.mjs`). A
// fixture coop that holds its own `app.toml` proves its jurisdiction, as
// Telar proves Spain's and Arbor the United States', and is held to every
// check but the richness, which is the tree's coop's, the one the app is
// shown on.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'smol-toml'
import { work } from './fixture/work.mjs'
import { finance } from './fixture/finance.mjs'
import { governance } from './fixture/governance.mjs'
import { meeting, meetingIds } from './fixture/meeting.mjs'
import { people } from './fixture/people.mjs'
import { rich } from './fixture/rich.mjs'
import { enabled } from './fixture/enabled.mjs'
import { jurisdictionData, parse as app } from './registry.mjs'
import { embedded, outline } from '../apps/org/core/libs/body/ts/src/models/outline.ts'

const repo = process.argv[2] ?? process.cwd()
const root = join(repo, 'apps/org/fixtures')
const errors = []

// The role templates the slices register from their migrations
// (`circle.register_role`), each a role every circle has, which a
// fixture's mandate may name as it names a role of its own.
const templates = (() => {
  const out = new Set()
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory() && e.name !== 'node_modules' && !e.name.startsWith('.')) {
        walk(join(dir, e.name))
      } else if (e.isFile() && e.name.endsWith('.sql')) {
        for (const m of readFileSync(join(dir, e.name), 'utf8').matchAll(/circle\.register_role\(\s*'([a-z][a-z0-9-]*)'/g)) {
          out.add(m[1])
        }
      }
    }
  }
  walk(join(repo, 'apps/org'))
  return out
})()

const check = (name) => {
  const dir = join(root, name)
  const read = (file) => {
    const path = join(dir, `${file}.toml`)
    return existsSync(path) ? parse(readFileSync(path, 'utf8')) : {}
  }
  const fail = (msg) => errors.push(`${name}: ${msg}`)
  const ids = (list, key = 'id') => new Set((list ?? []).map((x) => x[key]))

  const member = read('membership')
  const circle = read('circle')
  const motion = read('motion')
  const document = read('document')
  const contact = read('contact')
  const invoice = read('invoice')
  const account = read('account')
  const returns = read('returns')
  const transaction = read('transaction')
  const person = read('person')

  const addresses = ids(member.member, 'address')
  const known = (addr, where) => {
    if (!addresses.has(addr)) {
      fail(`${where}: ${addr} is no member`)
    }
  }
  const has = (set, id, what, where) => {
    if (!set.has(id)) {
      fail(`${where}: no ${what} ${id}`)
    }
  }

  const circles = ids(circle.circle)
  // Each role template a slice registers is a role there is, every
  // circle's.
  const roles = new Set([...ids(circle.role), ...templates])
  const everywhere = new Set([...(circle.role ?? []).filter((r) => r.circle === '*').map((r) => r.id), ...templates])
  // Circles never nest: none names a parent, and one only is the assembly.
  for (const c of circle.circle ?? []) {
    if ('parent' in c) {
      fail(`circle ${c.id}: circles never nest, so a circle names no parent`)
    }
  }
  if ((circle.circle ?? []).filter((c) => c.assembly).length !== 1) {
    fail('circle: one circle, and one only, is the assembly')
  }
  // A circle decides by a procedure the motion feat holds: one of the
  // four its migrations make, or one a closed motion's procedure policy
  // makes, by the name its wording marks. No write sets a circle's
  // procedure, so this check is what holds the seed's to it.
  const made = (motion.motion ?? [])
    .filter((d) => d.closed)
    .flatMap((d) => d.action ?? [])
    .filter((m) => m.kind === 'policy' && m.args?.kind === 'procedure')
    .map((m) => /\{\s*procedure\s*:\s*([^{}]*?)\s*\}/.exec(m.args.wording ?? '')?.[1])
  const procedures = new Set(['consent', 'majority', 'two-thirds', 'election', ...made])
  for (const c of circle.circle ?? []) {
    if (!procedures.has(c.procedure ?? 'consent')) {
      fail(`circle ${c.id}: decides by ${c.procedure}, which is no procedure`)
    }
  }
  for (const r of circle.role ?? []) {
    if (r.circle !== '*') {
      has(circles, r.circle, 'circle', `role ${r.id}`)
    }
  }
  // A mandate is a policy a closed motion adopted: its sentence marks its
  // grantee, a role the circles have, for a collective mandate a circle,
  // a role every circle has marked with a circle, that role as it is held
  // in that circle, or the members of a circle or of every circle
  // (`{members: every}`), only one, never a person nor a right, and a power
  // named as an id. A right is a policy of its own kind: it marks the
  // people it is given to, every person, member or employee, and a power.
  const policies = (motion.motion ?? [])
    .filter((d) => d.closed)
    .flatMap((d) => (d.action ?? []).map((m, i) => ({ m, where: `${d.id}/${i + 1}` })))
    .filter(({ m }) => m.kind === 'policy' && ['mandate', 'right'].includes(m.args?.kind))
  for (const { m, where } of policies) {
    const marked = (name) => new RegExp(`\\{\\s*${name}\\s*:\\s*([^{}]*?)\\s*\\}`).exec(m.args.wording ?? '')?.[1]
    const kind = m.args.kind
    if (kind === 'right') {
      has(new Set(['person', 'member', 'employee']), marked('right'), 'right', `right ${where}`)
    } else if (marked('person') || marked('right')) {
      fail(`mandate ${where}: is granted to a role, a circle's members or a circle, never to ${marked('person') ? 'a person' : 'a right'}`)
    } else if (marked('members')) {
      if (marked('role') || marked('circle')) {
        fail(`mandate ${where}: the members of a circle name no role and no circle beside them`)
      } else if (marked('members') !== 'every') {
        has(circles, marked('members'), 'circle', `mandate ${where}`)
      }
    } else if (marked('role') && marked('circle')) {
      has(circles, marked('circle'), 'circle', `mandate ${where}`)
      has(everywhere, marked('role'), 'role every circle has', `mandate ${where}`)
    } else if (marked('circle')) {
      has(circles, marked('circle'), 'circle', `mandate ${where}`)
    } else {
      has(roles, marked('role'), 'role', `mandate ${where}`)
    }
    if (!/^[a-z]+(-[a-z]+)*$/.test(marked('power') ?? '')) {
      fail(`${kind} ${where}: power ${marked('power')} is no id`)
    }
  }

  const everyone = ids(person.person, 'address')
  for (const p of [...(member.member ?? []), ...(read('employment').worker ?? [])]) {
    if (!everyone.has(p.address)) {
      fail(`${p.address}: no person holds their membership or employment`)
    }
  }
  // A hire makes its worker a member of the circle they work in, which
  // is a circle of the coop and not its root, whose members are the
  // membership feat's.
  const assembly = (circle.circle ?? []).find((c) => c.assembly)?.id
  for (const w of read('employment').worker ?? []) {
    if (w.working !== undefined && !ids(circle.circle).has(w.working)) {
      fail(`worker ${w.address}: works in ${w.working}, which is no circle`)
    } else if (w.working !== undefined && w.working === assembly) {
      fail(`worker ${w.address}: works in the root circle, whose members are the membership feat's; name a working circle`)
    }
  }
  for (const d of person.device ?? []) {
    if (!everyone.has(d.address)) {
      fail(`device: ${d.address} is no person`)
    }
  }
  // A person contact is a core person, whose name, email and phone are
  // core's; a company keeps its own name and names no person.
  for (const c of contact.contact ?? []) {
    if ((c.kind ?? 'company') === 'person') {
      if (!everyone.has(c.person)) {
        fail(`contact ${c.id}: ${c.person ?? 'no address'} is no person`)
      } else if (c.name || c.email || c.phone) {
        fail(`contact ${c.id}: a person's name, email and phone are person.toml's`)
      }
    } else if (c.person || !c.name) {
      fail(`contact ${c.id}: a company names no person and has a name of its own`)
    }
  }

  const motions = ids(motion.motion)
  for (const d of motion.motion ?? []) {
    has(circles, d.circle, 'circle', `motion ${d.id}`)
    known(d.proposer, `proposer of ${d.id}`)
    for (const v of d.vote ?? []) {
      known(v.member, `vote on ${d.id}`)
    }
  }

  // Every record that names its owning circle names one the coop has;
  // one that names none is the root's.
  for (const [file, key] of [['project', 'project'], ['meeting', 'meeting'], ['expense', 'expense'], ['bill', 'bill'], ['document', 'document']]) {
    for (const r of read(file)[key] ?? []) {
      if (r.circle !== undefined) {
        has(circles, r.circle, 'circle', `${key} ${r.id}`)
      }
    }
  }

  const documents = ids(document.document)
  const versions = new Set((document.document ?? []).flatMap((d) => (d.version ?? []).map((v) => v.id)))
  const outlines = new Map()
  for (const v of (document.document ?? []).flatMap((d) => d.version ?? [])) {
    try {
      outlines.set(v.id, outline(v.block ?? [], v.id))
    } catch (e) {
      fail(e.message)
      continue
    }
    const drawn = { motions, meetings: meetingIds(read) }
    for (const e of embedded(outlines.get(v.id))) {
      if (!drawn[e.embed]) {
        fail(`${v.id}: embeds a Ref of ${e.embed}, which no feat plugs into the embed socket`)
      } else {
        has(drawn[e.embed], e.ref, e.embed, `${v.id}'s embed`)
      }
    }
  }
  const texts = (fs) => fs.flatMap((f) => [f.runs.map((r) => r.text).join(''), ...texts(f.children)])
  for (const c of (document.document ?? []).flatMap((d) => d.comment ?? [])) {
    has(versions, c.version, 'version', 'comment')
    known(c.author, 'comment')
    if (outlines.has(c.version) && !texts(outlines.get(c.version)).some((t) => t.includes(c.quote))) {
      fail(`comment on ${c.version}: no block holds “${c.quote}”`)
    }
  }

  const contacts = ids(contact.contact)
  const clients = ids((contact.contact ?? []).filter((c) => c.client))
  const invoices = new Map((invoice.invoice ?? []).map((i) => [i.id, i]))
  const accounts = ids(account.account, 'code')
  const periods = ids(account.period, 'month')
  const distributions = ids(returns.distribution)

  // A surplus distribution splits the whole surplus, each share at its
  // percent, counted in hundredths of a percent as the schema keeps them
  const hundredths = (x) => Math.round(x.percent * 100)
  for (const a of returns.distribution ?? []) {
    const shares = a.share ?? []
    const percent = shares.reduce((s, x) => s + hundredths(x), 0) / 100
    const amount = shares.reduce((s, x) => s + x.amount, 0)
    if (percent !== 100 || amount !== a.surplus) {
      fail(`distribution ${a.id}: shares make ${percent} % and ${amount}, not 100 % of ${a.surplus}`)
    }
    for (const x of shares) {
      if (x.amount * 10000 !== a.surplus * hundredths(x)) {
        fail(`distribution ${a.id}: the ${x.kind} share is not ${x.percent} % of the surplus`)
      }
    }
  }
  const entries = new Map((transaction.entry ?? []).map((e) => [e.id, e]))

  // Each graft's links resolve on both sides
  // A circle's member is a person or a role; a tenure is a person's, of a
  // role in its own circle, or in any for a `*` role, and no more of them
  // overlap in a circle than the role's holders allow
  const sitting = read('circle')
  for (const m of sitting.member ?? []) {
    has(circles, m.circle, 'circle', 'member')
    if (!m.person === !m.role) {
      fail(`member of ${m.circle}: is a person or a role, one of the two`)
    } else if (m.person) {
      known(m.person, 'member')
    } else {
      has(roles, m.role, 'role', 'member')
    }
  }
  const byRole = new Map((circle.role ?? []).map((r) => [r.id, r]))
  const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null)
  const overlap = (a, b) => (!a.since || !b.until || day(a.since) < day(b.until)) && (!b.since || !a.until || day(b.since) < day(a.until))
  const tenures = sitting.tenure ?? []
  for (const t of tenures) {
    const where = `tenure of ${t.holder} as ${t.role} in ${t.circle}`
    has(circles, t.circle, 'circle', where)
    known(t.holder, where)
    const r = byRole.get(t.role)
    if (!r) {
      has(roles, t.role, 'role', where)
    } else if (r.circle !== '*' && r.circle !== t.circle) {
      fail(`${where}: the ${t.role} role is ${r.circle}'s`)
    } else if (r.holders && tenures.filter((o) => o.role === t.role && o.circle === t.circle && overlap(o, t)).length > r.holders) {
      fail(`${where}: the role is held by ${r.holders} at most at once`)
    }
  }
  // What a motion moves to adopt or approve names a version or a
  // distribution, and an adoption made is one a motion moved to make
  const moves = new Set()
  for (const d of motion.motion ?? []) {
    for (const m of d.action ?? []) {
      if (m.kind === 'adopt') {
        has(versions, m.args?.version, 'version', `action of ${d.id}`)
        moves.add(`${d.id} ${m.args?.version}`)
      } else if (m.kind === 'distribution') {
        has(distributions, m.args?.distribution, 'distribution', `action of ${d.id}`)
      }
    }
  }
  for (const a of read('graft.document-motion').adoption ?? []) {
    has(documents, a.document, 'document', 'adoption')
    has(versions, a.version, 'version', 'adoption')
    if (!moves.has(`${a.motion} ${a.version}`)) {
      fail(`adoption of ${a.version}: ${a.motion} has no action to adopt it`)
    }
  }
  for (const b of read('graft.contact-invoice').billing ?? []) {
    has(new Set(invoices.keys()), b.invoice, 'invoice', 'billing')
    has(contacts, b.contact, 'contact', 'billing')
    if (contacts.has(b.contact) && !clients.has(b.contact)) {
      fail(`billing of ${b.invoice}: ${b.contact} is no client`)
    }
  }
  for (const p of read('graft.invoice-transaction').posting ?? []) {
    has(new Set(invoices.keys()), p.invoice, 'invoice', 'posting')
    has(new Set(entries.keys()), p.entry, 'entry', 'posting')
  }

  // The account-transaction graft: each line's code is an account, and each
  // entry falls in a period the accounts keep
  for (const e of entries.values()) {
    has(periods, e.date.toISOString().slice(0, 7), 'period', `entry ${e.id}`)
    for (const l of e.line) {
      has(accounts, l.account, 'account', `entry ${e.id}`)
    }
  }

  // The books balance, entry by entry, and a line's side carries its
  // direction: its amount is positive, on exactly one side
  for (const e of entries.values()) {
    for (const l of e.line) {
      const sides = [l.debit, l.credit].filter((x) => x !== undefined)
      if (sides.length !== 1 || !(sides[0] > 0)) {
        fail(`entry ${e.id}: a line on account ${l.account} needs one positive amount, debit or credit`)
      }
    }
    const debit = e.line.reduce((s, l) => s + (l.debit ?? 0), 0)
    const credit = e.line.reduce((s, l) => s + (l.credit ?? 0), 0)
    if (debit !== credit) {
      fail(`entry ${e.id} debits ${debit} and credits ${credit}`)
    }
  }

  // Invoices add up, and what clients owe in the books is what is unpaid
  let owed = 0
  for (const i of invoices.values()) {
    if (i.net + i.vat !== i.total) {
      fail(`invoice ${i.id}: net and VAT do not make the total`)
    }
    const paid = (i.payment ?? []).reduce((s, p) => s + p.amount, 0)
    if (paid > i.total) {
      fail(`invoice ${i.id}: paid more than its total`)
    }
    owed += i.voided ? 0 : i.total - paid
  }
  const receivable = [...entries.values()].flatMap((e) => e.line)
    .filter((l) => l.account === '411')
    .reduce((s, l) => s + (l.debit ?? 0) - (l.credit ?? 0), 0)
  if (receivable !== owed) {
    fail(`the books say clients owe ${receivable}, the invoices ${owed}`)
  }

  work(read, fail)
  // The codes the ledger's roles name in the fixture's jurisdiction: its
  // own app.toml's, or the tree's coop's.
  const toml = existsSync(join(dir, 'app.toml')) ? join(dir, 'app.toml') : join(repo, 'apps/org/app.toml')
  const data = jurisdictionData(repo, app(readFileSync(toml, 'utf8'))).data
  finance(read, fail, { ...data.transaction?.codes, ...data.account?.codes })
  governance(read, fail)
  meeting(read, fail)
  people(read, fail)
  if (!existsSync(join(dir, 'app.toml'))) {
    rich(read, fail, repo)
  }
  enabled(read, fail)
}

const names = existsSync(root) ? readdirSync(root) : []
names.forEach(check)
if (errors.length) {
  console.error(errors.map((e) => `fixture check: ${e}`).join('\n'))
  process.exit(1)
}
console.log(`fixture check: ${names.join(', ')} consistent`)
