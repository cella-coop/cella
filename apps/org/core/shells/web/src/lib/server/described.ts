import { item } from './calls.ts'
import { using } from './db.ts'
import { openapi } from './openapi.ts'
import { COOKIE } from './session.ts'
import { served } from './slices.ts'

// Every call the shell serves over HTTP, described as OpenAPI 3.1, as
// the slice registry mounts them and with the power each command needs,
// as its slice's SQL registers it in `cella.power`: read once, at the
// first read, since only a build's migrations register a power, and read
// again where that read failed.
let described: Promise<ReturnType<typeof openapi>> | undefined

const describe = async () => {
  const rows = await using(null, async (db) => (await db.query<{ op: string; power: string }>('SELECT op, power FROM cella.power')).rows)
  return openapi({ ...served(), item: item.schema, powers: new Map(rows.map((r) => [r.op, r.power])) }, COOKIE)
}

export function description() {
  described ??= describe().catch((e: unknown) => {
    described = undefined
    throw e
  })
  return described
}

// The description's fingerprint, its `info.version`, which every answer
// of a call under `/api/` names in its `cella-description` header, so a
// client that keeps the description reads it again only when it changed
// (architecture/shells.md, "Rest"); none where it cannot be read.
export const fingerprint = (): Promise<string | null> => description().then(
  (d) => d.info.version,
  () => null,
)
