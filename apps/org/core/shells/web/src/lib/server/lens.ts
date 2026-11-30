import { today, type Db } from '@cella/org-db'
import { assembly, kept, lenses } from '@cella/org-circle/api'
import type { Lens } from '@cella/org-circle/models'
import { asLayout, wheres, type Field, type Preset } from '@cella/org-ui/models'

// What is read of the request's cookies.
type Jar = { get(name: string): string | undefined }

// The circles the coop selector offers the member, the assembly first,
// then those they sit in, and the circle they are in, their lens: the
// circle their cookie names where they read it, else the assembly, the
// coop's root, which reads its own records as any circle does.
export async function lensing(db: Db, cookies: Jar, actor: string): Promise<{ circles: Lens[]; lens: Lens | null }> {
  const circles = await lenses(db, actor, await today(db))
  const named = cookies.get('cella-lens')
  return { circles, lens: circles.find((c) => c.id === named) ?? circles.find((c) => c.assembly) ?? null }
}

// The circle a collection is read through, the one the member is in, the
// assembly where they read no circle's row that would put them in another;
// signed out, none.
export async function lensed(db: Db, cookies: Jar, actor: string | null): Promise<string | null> {
  return actor ? ((await lensing(db, cookies, actor)).lens?.id ?? (await assembly(db))) : null
}

// A circle's own views of collection `name`, as tabs beside All: those of
// `inside`, the circle the member is in, and in the assembly every view a
// circle publishes to the coop, elsewhere only one the address asks for
// (`asked`), so a pinned one opens in any circle. Each reads its own
// circle's rows wherever it is opened, by a condition on the collection's
// circle and across circles, through the collection's own query, so what
// a reader sees of it is what they may read; a spec whose conditions name
// no field of the collection is left out.
export async function circled(db: Db, name: string, inside: string | null, asked: string | null, fs: Field[]): Promise<Preset[]> {
  if (!inside) {
    return []
  }
  const root = await assembly(db)
  const owning = fs.some((f) => f.key === 'circle')
  return (await kept(db, name, inside))
    .filter((k) => k.circle === inside || inside === root || `w-${k.view}` === asked)
    .flatMap((k) => {
      const s = k.spec as Record<string, unknown>
      try {
        const where = wheres(s.where ?? [], fs).filter((w) => !owning || w.field !== 'circle')
        const list = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : undefined)
        return [{
          id: `w-${k.view}`,
          name: k.name,
          ...(asLayout(s.layout as string) ? { layout: asLayout(s.layout as string) } : {}),
          where: owning ? [...where, { field: 'circle', is: [k.circle] }] : where,
          ...(list(s.hide) ? { hide: list(s.hide) } : {}),
          ...(list(s.order) ? { order: list(s.order) } : {}),
          ...(list(s.cards) ? { cards: list(s.cards) } : {}),
          ...(typeof s.by === 'string' ? { by: s.by } : {}),
          ...(typeof s.columns === 'string' ? { columns: s.columns } : {}),
          ...(typeof s.on === 'string' ? { on: s.on } : {}),
          ...(s.sort && typeof s.sort === 'object' ? { sort: s.sort as Preset['sort'] } : {}),
          across: owning,
        } satisfies Preset]
      } catch {
        return []
      }
    })
}
