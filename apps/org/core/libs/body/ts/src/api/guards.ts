// The three guards every feat keeping a body registers on its body's
// save, each in its own schema (`<schema>.contributed`, `.based`,
// `.legible`): SQL's alone, listed so in its pg driver's guards
// (architecture/record-changes.md, "Rules, enforced twice"). Who may contribute and
// who reads the record are authority, which the notary alone enforces;
// the body the save replaced is read under the row's lock in the save's
// own transaction, which is concurrency, SQL's alone too.
export const bodyGuards = (schema: string): { fn: string; sqlOnly: string }[] => [
  { fn: `${schema}.contributed`, sqlOnly: 'authority: each contributor holds discuss in the record\'s circle, as the notary reads it' },
  { fn: `${schema}.based`, sqlOnly: 'concurrency: the save merged the body the record held, read under its row\'s lock' },
  { fn: `${schema}.legible`, sqlOnly: 'authority: the saver reads the record, by its row-level policy\'s terms' },
]
