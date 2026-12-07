import { readdirSync } from 'node:fs'

// fixture check, enabling: every circle enables each feature it holds
// rows of. A row is its circle's, the root's where it names none; a row
// a record holds, as a meeting's item or a task's comment, is its
// record's, so its record stands for it. A graft's row is the circle's of
// the record it attaches to, as its write names it, and needs each
// feature the graft joins; a graft whose rows no powered write makes, as
// a posting or a tabling, needs none, nor do core's records, motions and
// membership, which every circle uses without enabling them
// (`apps/org/core/feats/circle/sql/014-enabled.sql`). A row in a circle
// that does not enable its feature fails, naming the feature, the circle
// and a row of it: a write over it there would be refused.

// A feat's own rows are derived: every table of rows in the fixture file
// of a feat the guard of enabling judges, every feat but motion and
// membership (`circle.judged`), is a record of that feat in the circle it
// names, a row it holds standing for it. The rows an op registered the
// root's by design makes (`circle.rootward`: a file's upload, a worker's
// hire, a journal entry's post) are the root's, which enables every
// feature, so one of them naming another circle fails too.
const feats = readdirSync(new URL('../../apps/org/feats', import.meta.url)).filter((f) => !['motion', 'membership'].includes(f)).sort()
const rootward = { file: ['file'], employment: ['worker'], transaction: ['entry'] }

// A row named by its id, its code or its number, else by its place in
// its table, so a row keyed by a person names none.
const named = (key, r, i) => `${key} ${r.id ?? r.code ?? r.number ?? `#${i + 1}`}`

// A feat's own tables of rows, as `read` gives its fixture file.
const own = (read, feat) =>
  Object.entries(read(feat))
    .filter(([, rows]) => Array.isArray(rows) && rows.length > 0 && rows.every((r) => r !== null && typeof r === 'object' && !Array.isArray(r)))
    .map(([key]) => ({ file: feat, key, needs: [feat], name: (r, i) => named(key, r, i), rootward: rootward[feat]?.includes(key) ?? false }))

// Each other kind of row that needs a feature enabled: a joint proposal's
// second circle and a graft's rows; the file and key that hold it, the
// features it needs, how it is named, and the circle it is in, given the
// circles of the records it attaches to.
const kinds = [
  { file: 'proposal', key: 'proposal', needs: ['proposal'], name: (r) => `proposal ${r.id}, authored jointly`, circle: (r) => r.joint, when: (r) => r.joint },
  { file: 'graft.contact-invoice', key: 'billing', needs: ['contact', 'invoice'], name: (r) => `billing of ${r.invoice} to ${r.contact}`, circle: (r, of) => of.invoice(r.invoice) },
  { file: 'graft.contact-project', key: 'commission', needs: ['contact', 'project'], name: (r) => `commission of ${r.project} by ${r.contact}`, circle: (r, of) => of.project(r.project) },
  { file: 'graft.document-membership', key: 'reading', needs: ['document'], name: (r) => `reading of ${r.version} by ${r.member}`, circle: (r, of) => of.version(r.version) },
  { file: 'graft.expense-file', key: 'receipt', needs: ['expense', 'file'], name: (r) => `receipt ${r.file} of ${r.expense}`, circle: (r, of) => of.expense(r.expense) },
  { file: 'graft.expense-project', key: 'rebill', needs: ['expense', 'project'], name: (r) => `rebill of ${r.expense} to ${r.project}`, circle: (r, of) => of.expense(r.expense) },
  { file: 'graft.invoice-project', key: 'charge', needs: ['invoice', 'project'], name: (r) => `charge of ${r.invoice} to ${r.project}`, circle: (r, of) => of.invoice(r.invoice) },
  { file: 'graft.meeting-membership', key: 'attendance', needs: ['meeting'], name: (r) => `attendance at ${r.meeting}`, circle: (r, of) => of.meeting(r.meeting) },
  { file: 'graft.membership-project', key: 'crew', needs: ['project'], name: (r) => `crew of ${r.project}`, circle: (r, of) => of.project(r.project) },
  { file: 'graft.membership-project', key: 'share', needs: ['project'], name: (r) => `share of ${r.project} for ${r.member}`, circle: (r, of) => of.project(r.project) },
  { file: 'graft.membership-task', key: 'assignment', needs: ['task'], name: (r) => `assignment of ${r.task} to ${r.member}`, circle: (r, of) => of.task(r.task) },
  { file: 'graft.motion-proposal', key: 'consideration', needs: ['proposal'], name: (r) => `consideration of ${r.proposal} by ${r.motion}`, circle: (r, of) => of.motion(r.motion) },
  { file: 'graft.project-task', key: 'filing', needs: ['project', 'task'], name: (r) => `filing of ${r.task} in ${r.project}`, circle: (r, of) => of.task(r.task) },
  { file: 'graft.file-membership', key: 'record', needs: ['file'], name: (r) => `record ${r.file} of ${r.member}` },
  { file: 'graft.employment-file', key: 'record', needs: ['employment', 'file'], name: (r) => `record ${r.file} of ${r.worker}` },
  { file: 'graft.employment-membership', key: 'candidacy', needs: ['employment'], name: (r) => `candidacy of ${r.worker}` },
]

export function enabled(read, fail, judged = feats) {
  const structure = read('circle')
  const root = (structure.circle ?? []).find((c) => c.assembly)?.id
  const enables = new Map((structure.enable ?? []).map((e) => [e.circle, new Set(e.features.split(',').map((f) => f.trim()).filter(Boolean))]))
  // The circle of a record by its id, the root's where it names none.
  const circleOf = (file, key) => {
    const by = new Map((read(file)[key] ?? []).map((r) => [r.id, r.circle ?? root]))
    return (id) => by.get(id) ?? root
  }
  const documents = read('document').document ?? []
  const versions = new Map(documents.flatMap((d) => (d.version ?? []).map((v) => [v.id, d.circle ?? root])))
  const of = {
    project: circleOf('project', 'project'),
    task: circleOf('task', 'task'),
    meeting: circleOf('meeting', 'meeting'),
    expense: circleOf('expense', 'expense'),
    invoice: circleOf('invoice', 'invoice'),
    motion: circleOf('motion', 'motion'),
    version: (id) => versions.get(id) ?? root,
  }

  // Each circle's first row of each feature it does not enable, and how
  // many such rows it holds.
  const missing = new Map()
  for (const k of [...judged.flatMap((feat) => own(read, feat)), ...kinds]) {
    for (const [i, r] of (read(k.file)[k.key] ?? []).entries()) {
      if (k.when && !k.when(r)) {
        continue
      }
      const circle = (k.circle ? k.circle(r, of) : r.circle) ?? root
      if (k.rootward && circle !== root) {
        fail(`circle ${circle}: holds ${k.name(r, i)}, which is the root's by design (circle.rootward) and names no circle`)
        continue
      }
      for (const feature of k.needs) {
        if (enables.get(circle)?.has(feature)) {
          continue
        }
        const at = `${circle} ${feature}`
        const m = missing.get(at) ?? { circle, feature, row: k.name(r, i), count: 0 }
        m.count++
        missing.set(at, m)
      }
    }
  }
  for (const { circle, feature, row, count } of missing.values()) {
    const more = count > 1 ? ` and ${count - 1} more` : ''
    fail(`circle ${circle}: holds ${row}${more}, and does not enable ${feature}: its [[enable]] lists each feature it holds rows of`)
  }
}
