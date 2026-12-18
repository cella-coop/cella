// The conformance suite's own checks: a guard's WHENs read from its
// migration, held to its rules compiled, a sqlOnly rule's WHEN kept by
// hand at its place, an ELSE that refuses among them; a guard registered
// and not listed, or listed and not registered, named; and the gaps
// listed with why; and each THEN held to its rule's words, compiled,
// a value it reads said alike in SQL and TypeScript.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { day, rule, said } from '@cella/org-models'
import { cases, caseWhens, gaps, saying, unheld, unlisted, unsaid, vary, type Columns, type Guard } from '../src/index.ts'

interface S {
  id: string | null
  status: string | null
  amount: number | null
}

const columns: Columns<S> = {
  id: { sql: 'e.id' },
  status: { sql: 'e.status', notNull: true },
  amount: { sql: 'x.amount', type: 'number' },
}

const sql = `
-- x:y:submit
CREATE FUNCTION x.submits(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no ' || coalesce(x.id, 'record, as WHEN reads')
    WHEN e.status <> 'draft' THEN CASE WHEN e.status = 'sent' THEN 'sent' ELSE 'not a draft' END
    WHEN (SELECT count(*) FROM x.line l WHERE l.record = e.id) = 0
      THEN 'no lines'
    WHEN x.amount < 0 THEN 'below none'
  END
  FROM (SELECT payload ->> 'id' AS id, (payload ->> 'amount')::bigint AS amount) x
  LEFT JOIN x.record e ON e.id = x.id;
END;

CREATE FUNCTION x.owned(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'not yours' WHERE false;
END;
`

const rules = [
  rule<S>({ on: 'x:y:submit', when: (s) => s.id.exists(), refuse: { reason: 'no record', fix: 'Name one.' } }),
  rule<S>({ on: 'x:y:submit', when: (s) => s.status.eq('draft'), refuse: { reason: 'not a draft', fix: 'Submit a draft.' } }),
  rule({ on: 'x:y:submit', sqlOnly: 'several records: its lines', refuse: { reason: 'no lines', fix: 'Add a line.' } }),
  rule<S>({ on: 'x:y:submit', when: (s) => s.amount.ge(0), refuse: { reason: 'below none', fix: 'Name an amount.' } }),
  rule<S>({ on: 'x:y:submit', when: (s) => s.amount.le(1000), refuse: { reason: 'too much', fix: 'Ask.' }, tsOnly: 'a preview\'s limit' }),
]

const guards: Guard<S>[] = [
  { fn: 'x.submits', on: ['x:y:submit'], columns },
  { fn: 'x.owned', sqlOnly: 'authority, the notary\'s' },
]

test('a guard\'s WHENs are those of its top-level CASE, a nested one\'s and a string\'s words aside', () => {
  assert.deepEqual(caseWhens(sql, 'x.submits'), [
    'e.id IS NULL',
    "e.status <> 'draft'",
    '(SELECT count(*) FROM x.line l WHERE l.record = e.id) = 0',
    'x.amount < 0',
  ])
  assert.equal(caseWhens(sql, 'x.owned'), null)
  assert.equal(caseWhens(sql, 'x.missing'), null)
})

test('each guard from rules holds its rules compiled, a sqlOnly rule\'s WHEN by hand, a tsOnly rule\'s none', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('a WHEN its rule does not compile to, a WHEN too many and a guard no CASE are named', () => {
  const drifted = sql.replace("WHEN e.status <> 'draft'", "WHEN e.status <> 'sent'")
  assert.match(unheld(drifted, rules, guards).join('\n'), /x\.submits on x:y:submit, WHEN 2/)
  assert.match(unheld(sql, rules.slice(1), guards).join('\n'), /has 4 WHENs, and 3 rules judge it/)
  assert.match(unheld(sql, rules, [{ fn: 'x.owned', on: ['x:y:submit'], columns }]).join('\n'), /x\.owned is no SELECT CASE/)
  const stray = rule<S>({ on: ['x:y:submit', 'x:y:other'], when: (s) => s.id.exists(), refuse: { reason: 'stray', fix: '' } })
  assert.match(unheld(sql, [...rules, stray], guards).join('\n'), /"stray" judges x:y:other, which no guard from rules runs/)
})

test('a guard registered and not listed, one listed and not registered, and one from rules on a command it does not list or not on one it does, are named', () => {
  const held = [{ op: 'x:y:submit', fn: 'x.submits(jsonb)' }, { op: 'x:y:submit', fn: 'x.owned(jsonb)' }]
  assert.deepEqual(unlisted(held, guards), [])
  assert.match(unlisted([...held, { op: 'x:y:submit', fn: 'x.new(jsonb)' }], guards).join('\n'), /x\.new guards a command/)
  assert.match(unlisted(held.slice(0, 1), guards).join('\n'), /x\.owned is listed, and no command is guarded by it/)
  // One function on two commands: each registration is held, one missing named.
  const both: Guard<S>[] = [{ fn: 'x.submits', on: ['x:y:submit', 'x:y:resubmit'], columns }]
  assert.match(unlisted([{ op: 'x:y:submit', fn: 'x.submits(jsonb)' }], both).join('\n'), /x\.submits is listed on x:y:resubmit, and does not guard it/)
  assert.match(unlisted([{ op: 'x:y:submit', fn: 'x.submits(jsonb)' }, { op: 'x:y:other', fn: 'x.submits(jsonb)' }], guards.slice(0, 1)).join('\n'), /x\.submits guards x:y:other, which its listing does not name/)
})

test('the gaps are listed, each with why, and a sqlOnly or tsOnly with none is refused', () => {
  assert.deepEqual(gaps(rules, guards), [
    "guard x.owned, sqlOnly: authority, the notary's",
    'rule "no lines", sqlOnly: several records: its lines',
    'rule "too much", tsOnly: a preview\'s limit',
  ])
  assert.throws(() => rule({ on: 'x:y:submit', sqlOnly: ' ', refuse: { reason: '', fix: '' } }), /says why/)
})

test('states vary near one that stands, the same for the same seed', () => {
  const near = { fitting: { id: 'a', status: 'draft', amount: 1 } as S, others: { status: ['sent'], amount: [-1, null] }, absent: { id: null } }
  const a = vary(near, 200, 7)
  assert.deepEqual(a, vary(near, 200, 7))
  assert.ok(a.some((s) => s.id === null) && a.some((s) => s.status === 'sent') && a.some((s) => s.amount === -1))
})

test('a CASE\'s ELSE that refuses is the place of a sqlOnly rule, last', () => {
  const approves = `CREATE FUNCTION x.approves(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'none'
    ELSE x.spread(e.id)
  END
  FROM x;
END;`
  assert.deepEqual(caseWhens(approves, 'x.approves'), ['e.id IS NULL', 'ELSE'])
  const g: Guard<S>[] = [{ fn: 'x.approves', on: ['x:y:approve'], columns }]
  const exists = rule<S>({ on: 'x:y:approve', when: (s) => s.id.exists(), refuse: { reason: 'none', fix: '' } })
  const spread = rule({ on: 'x:y:approve', sqlOnly: 'several records: its spread', refuse: { reason: 'too wide', fix: '' } })
  assert.deepEqual(unheld(approves, [exists, spread], g), [])
  const draft = rule<S>({ on: 'x:y:approve', when: (s) => s.status.eq('draft'), refuse: { reason: 'draft', fix: '' } })
  assert.match(unheld(approves, [exists, draft], g).join('\n'), /its ELSE refuses, which no rule compiles to/)
})

test('a WHEN whose THEN is NULL lets the write stand, and no rule compiles to it', () => {
  const records = `CREATE FUNCTION x.records(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'none'
    WHEN e.status <> 'draft' THEN NULL
  END
  FROM x;
END;`
  assert.deepEqual(caseWhens(records, 'x.records'), ['e.id IS NULL', "e.status <> 'draft' THEN NULL"])
  assert.match(unheld(records, rules.slice(0, 2), [{ fn: 'x.records', on: ['x:y:submit'], columns }]).join('\n'), /WHEN 2/)
  // So is one whose NULL is cast or in parentheses.
  assert.deepEqual(caseWhens(records.replace('THEN NULL', 'THEN (NULL::text)'), 'x.records')?.[1], "e.status <> 'draft' THEN NULL")
})

test('a guard that names its own rules is held to those alone, beside another on its command', () => {
  const amounts = `
CREATE FUNCTION x.amounts(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN x.amount < 0 THEN 'below none'
  END
  FROM (SELECT (payload ->> 'amount')::bigint AS amount) x;
END;
`
  const record = rules.slice(0, 3)
  const amount = rules.slice(3)
  const both: Guard<S>[] = [
    { fn: 'x.submits', on: ['x:y:submit'], columns, rules: record },
    { fn: 'x.amounts', on: ['x:y:submit'], columns, rules: amount },
  ]
  const once = sql.replace("    WHEN x.amount < 0 THEN 'below none'\n", '')
  assert.deepEqual(unheld(once + amounts, rules, both), [])
  assert.match(unheld(sql + amounts, rules, both).join('\n'), /x\.submits on x:y:submit has 4 WHENs, and 3 rules judge it/)
  assert.match(unheld(once, rules, [both[0]]).join('\n'), /"below none" judges x:y:submit, which no guard from rules runs/)
})

// A guard that says its rules' words: each THEN its rule's reason and
// fix, compiled, a sqlOnly rule's among them.
const say = `
CREATE FUNCTION x.sends(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN e.id IS NULL THEN 'no record. Name one.'
    WHEN e.status <> 'draft' THEN coalesce(e.id::text, 'none') || ' is ' || coalesce(e.status::text, 'none') || '. Send a draft.'
    WHEN (SELECT count(*) FROM x.line l WHERE l.record = e.id) = 0
      THEN coalesce(e.id::text, 'none') || ' has no lines. Add a line.'
  END
  FROM x;
END;
`

const sends = [
  rule<S>({ on: 'x:y:send', when: (s) => s.id.exists(), refuse: { reason: 'no record', fix: 'Name one.' } }),
  rule<S>({ on: 'x:y:send', when: (s) => s.status.eq('draft'), refuse: { reason: '{id} is {status}', fix: 'Send a draft.' } }),
  rule({ on: 'x:y:send', sqlOnly: 'several records: its lines', refuse: { reason: '{id} has no lines', fix: 'Add a line.' } }),
]

const sending: Guard<S>[] = [{ fn: 'x.sends', on: ['x:y:send'], columns }]

test('a guard\'s THENs are read with its WHENs, a nested CASE\'s and a line\'s break aside', () => {
  assert.deepEqual(
    cases(sql, 'x.submits')?.map((c) => c.then),
    ["'no ' || coalesce(x.id, 'record, as WHEN reads')", "CASE WHEN e.status = 'sent' THEN 'sent' ELSE 'not a draft' END", "'no lines'", "'below none'"],
  )
  assert.equal(cases(say, 'x.sends')?.[2].then, "coalesce(e.id::text, 'none') || ' has no lines. Add a line.'")
})

test('a rule\'s words compile to SQL, each placeholder its column as text and never null, and one no column maps is refused', () => {
  assert.equal(saying(sends[0], columns), "'no record. Name one.'")
  assert.equal(saying(sends[1], columns), "coalesce(e.id::text, 'none') || ' is ' || coalesce(e.status::text, 'none') || '. Send a draft.'")
  const owed = rule<S>({ on: 'x:y:send', when: (s) => s.amount.ge(0), refuse: { reason: 'owes {amount}', fix: 'Pay {owner}.' } })
  assert.throws(() => saying(owed, columns), /no column for the rule's field owner/)
  const listed = { ...columns, lines: { from: 'x.line l', fields: { n: 'l.n' } } } as Columns<S>
  assert.throws(() => saying(rule<S>({ on: 'x:y:send', when: (s) => s.id.exists(), refuse: { reason: '{lines}', fix: '' } }), listed), /a list, and a rule's words name a value alone/)
  const owes = rule<S>({ on: 'x:y:send', when: (s) => s.amount.ge(0), refuse: { reason: 'owes {amount}', fix: 'Pay.' } })
  assert.equal(saying(owes, { ...columns, amount: { sql: 'x.amount + 1' } } as Columns<S>), "'owes ' || coalesce((x.amount + 1)::text, 'none') || '. Pay.'")
})

test('said writes the same words in TypeScript, a missing value as none and a day as written', () => {
  assert.equal(said(sends[1], { id: 'r-1', status: 'sent' }), 'r-1 is sent. Send a draft.')
  assert.equal(said(sends[1], { id: null, status: 'sent' }), 'none is sent. Send a draft.')
  const dated = rule<{ on: string }>({ on: 'x:y:send', when: (s) => s.on.exists(), refuse: { reason: 'on {on}', fix: 'Then.' } })
  assert.equal(said(dated, { on: day('2026-12-10') }), 'on 2026-12-10. Then.')
})

test('each guard from rules says its rules\' words, a sqlOnly rule\'s too, and a THEN that drifts is named', () => {
  assert.deepEqual(unsaid(say, sends, sending), [])
  const drifted = say.replace("'. Send a draft.'", "': send a draft'")
  assert.match(unsaid(drifted, sends, sending).join('\n'), /x\.sends on x:y:send, THEN 2: the guard says[\s\S]*and its rule "\{id\} is \{status\}" compiles to/)
  const lines = say.replace("' has no lines. Add a line.'", "' holds no line'")
  assert.match(unsaid(lines, sends, sending).join('\n'), /x\.sends on x:y:send, THEN 3/)
  // A value said bare, which a missing one would make null, letting the
  // write stand, is named.
  const bare = say.replace("coalesce(e.id::text, 'none') || ' is '", "e.id || ' is '")
  assert.match(unsaid(bare, sends, sending).join('\n'), /THEN 2/)
})
