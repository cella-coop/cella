// linking: the rule "No graft only links a record to a file" (AGENTS.md,
// "Placement"; architecture.md, "Attachments"). A record's files are its
// attachments, core blob's, which the feat keeping the record attaches by
// its own command: a graft joining `file` whose every op attaches
// (`…:attach`) and whose SQL makes no function but its guards and its
// folds holds nothing an attachment does not, and is refused. One that
// carries a feat's own write, as expense-file's capture, or that reads
// the file by more, as file-membership's opens, passes.

// The ops a slice's `models/commands.ts` declares, by their quoted names.
export const opsOf = (actions) => [...actions.matchAll(/'([a-z][a-z-]*:[a-z][a-z-]*:[a-z][a-z-]*)'\s*:/g)].map((m) => m[1])

// Why a graft only links a record to a file, or null: `name` the graft's,
// `ops` its declared ops, `sql` all its SQL, whose guards and folds name
// the ops it carries, a feat's own among them.
export function linksOnly({ name, ops, sql }) {
  const all = [...ops, ...[...sql.matchAll(/'([a-z][a-z-]*:[a-z][a-z-]*:[a-z][a-z-]*)'/g)].map((m) => m[1])]
  if (!name.split('-').includes('file') || !all.length || !all.every((op) => op.endsWith(':attach'))) {
    return null
  }
  const made = [...sql.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*)/gi)].map((m) => m[1].toLowerCase())
  const registered = new Set(
    [...sql.matchAll(/'([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*)\(jsonb\)'/gi)].map((m) => m[1].toLowerCase()),
  )
  const other = made.filter((f) => !registered.has(f) && !/\.fold_/.test(f))
  return other.length
    ? null
    : `${name}: only links a record to a file, every op attaching and its SQL making no function but its guards and folds: attach it to the record instead, by its feat's own command through core blob's \`attaching\` (architecture.md, "Attachments")`
}
