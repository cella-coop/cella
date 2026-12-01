import { words } from '@cella/org-actions'

// A write's outcome as the page receives it from its action: settled with
// its log entry, refused with its reason, pending on its receipt, failed
// before any verdict, or unknown when no answer came back; what reacted
// to it, and what plugins' effects did once it had committed; and, for a write of several stopped part-way, the fields of
// those it wrote first, which stand.
export interface Outcome {
  op: string
  state: 'settled' | 'pending' | 'refused' | 'failed' | 'unknown'
  entry?: number
  verdict?: number
  receipt?: number
  reason?: string
  then: Outcome[]
  after?: Outcome[]
  spent?: string[]
}

// The lines an outcome shows, in order: the write, what reacted to it,
// then what plugins' effects did once it had committed, each with what
// reacted to it and what followed it in turn, so a plugin's refusal or
// failure shows with its reason beside the write it followed.
export interface Line {
  outcome: Outcome
  then: boolean
  after: boolean
}

export function listed(o: Outcome, after = false, then = after): Line[] {
  return [
    { outcome: o, then, after },
    ...o.then.flatMap((t) => listed({ ...t, after: undefined }, after, true)),
    ...(o.after ?? []).flatMap((a) => listed(a, true)),
  ]
}

// The op an outcome names when the shell cannot say which write it was.
export const none = 'none:none:none'

// What an outcome says to the person who wrote: the action, as a button
// says it (`Approve expense`), what came of it in plain words (`Approved`,
// `Refused`), and where the notary keeps it, quietly, for those who care:
// the log entry a settled write appended, linked; the verdict a refusal
// came after; the receipt a pending one waits on.
export interface Said {
  label: string | null
  word: string
  kept: { text: string; href?: string } | null
}

export function said(o: Outcome): Said {
  const w = o.op === none ? null : words(o.op)
  const label = w?.label ?? null
  switch (o.state) {
    case 'settled':
      return { label, word: w?.state ?? 'Done', kept: o.entry ? { text: `log entry ${o.entry}`, href: `/log/${o.entry}` } : null }
    case 'pending':
      return { label, word: 'Pending', kept: o.receipt ? { text: `receipt ${o.receipt}` } : null }
    case 'refused':
      return { label, word: 'Refused', kept: o.verdict ? { text: `verdict ${o.verdict}` } : null }
    case 'failed':
      return { label, word: 'Not submitted', kept: null }
    case 'unknown':
      return { label, word: 'No answer came back', kept: null }
  }
}
