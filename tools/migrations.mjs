// Migrations go by stable ids. A migration's id is its app, the feat or
// graft whose SQL it is and its file name, `org:membership/003-seats.sql`,
// or for an app's core `org:core/notary/001-cella.sql`: it holds while a
// feat moves in the tree, which changes its path. Until launch a migration
// is rewritten in place and every database rebuilt, so a database that
// applied a file since edited is refused, with the words to reset it.

// The id of a migration by its path from the repository's root,
// `apps/<app>/…/sql/<file>`, or a laid-out slice's
// `apps/<app>/…/server/drivers/pg/<file>`.
export const idOf = (path) => {
  const [, app, ...rest] = path.split('/')
  const file = rest.pop()
  const dirs = rest.at(-1) === 'sql' ? rest.slice(0, -1) : rest.slice(-3).join('/') === 'server/drivers/pg' ? rest.slice(0, -3) : rest
  // A core feat keeps the id it had beside core's libraries,
  // `org:core/circle/…`, now that core holds it in its feats/.
  const own = dirs[0] === 'core' && dirs[1] === 'feats' ? ['core', ...dirs.slice(2)] : dirs
  const at = own.findLastIndex((_, i) => i > 0 && (own[i - 1] === 'feats' || own[i - 1] === 'grafts'))
  const owner = at < 0 ? own : [own[at], ...own.slice(at + 1).filter((d, i) => i > 0 || d !== 'core')]
  return `${app}:${[...owner, file].join('/')}`
}

// What a database applied that the tree has since edited, comparing what
// it recorded, id to hash, with the migrations on disk, each `{ id, path,
// hash }`: one refusal per file edited and, where `files` is the whole
// tree, per file gone or renamed, each saying how to rebuild.
const RESET = 'until launch a migration is rewritten in place and the database rebuilt: `cella db reset` (`--seed lanterne` to seed it), or drop the database and migrate it anew'
export const edited = (applied, files, { whole = true } = {}) => {
  const ids = new Set(files.map((f) => f.id))
  return [
    ...files.filter((f) => applied.has(f.id) && applied.get(f.id) !== f.hash).map((f) => `${f.path} (${f.id}) was edited after this database applied it; ${RESET}`),
    ...(whole ? [...applied.keys()].filter((id) => !ids.has(id)).map((id) => `${id} was applied to this database and is gone from the tree; ${RESET}`) : []),
  ]
}
