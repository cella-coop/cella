// What an entry says in Activity: its op's verb in the past and its thing,
// and the record it links to, read from the ids `cella.records` gives,
// since an entry keeps nothing else of what a write was about; a record
// its reader cannot read, which it gives no id of, is Restricted.

import { noun as nounOf, past } from '@cella/org-commands'

// The pages the shell shows a record of each kind on, by the name an
// entry's form holds its id under, or the general thing with its feat.
const pages: Record<string, string> = {
  account: 'accounts',
  bill: 'bills',
  circle: 'circles',
  contact: 'contacts',
  device: 'devices',
  distribution: 'distributions',
  document: 'documents',
  expense: 'expenses',
  file: 'files',
  'import run': 'imports',
  invoice: 'invoices',
  meeting: 'meetings',
  member: 'people',
  motion: 'motions',
  'account period': 'periods',
  person: 'people',
  project: 'projects',
  report: 'reports',
  task: 'tasks',
  transaction: 'transactions',
}

const article = (noun: string) => (/^[aeiou]/.test(noun) ? `an ${noun}` : `a ${noun}`)

export interface Said {
  text: string
  // The record's page, where the entry names a record the shell shows.
  href?: string
  // Whether that record is one its reader cannot read: the line says so,
  // with no id and no link.
  restricted?: true
}

// `feat:thing:verb`, a graft's feats joined by `-`: the line says the verb
// and the thing, and links to the first record among the thing's and each
// feat's that has a page, the thing's first; where its reader cannot read
// that record, it says the thing alone and Restricted.
export function said(op: string, records: Record<string, string | number | null> = {}): Said {
  const [slice = '', thing = '', verb = ''] = op.split(':')
  const feats = slice.split('-')
  const noun = nounOf(op)
  const kind = (k: string) => (k === thing ? noun : k)
  const found = [thing, ...feats].find((k) => records[k] !== undefined && pages[kind(k)])
  const done = past(verb)
  if (found === undefined) {
    return { text: `${done} ${article(noun)}` }
  }
  if (records[found] === null) {
    return { text: `${done} ${article(noun)} · Restricted`, restricted: true }
  }
  const id = String(records[found])
  const href = `/${pages[kind(found)]}/${encodeURIComponent(id)}`
  return found === thing ? { text: `${done} ${noun} ${id}`, href } : { text: `${done} ${article(noun)} in ${found} ${id}`, href }
}
