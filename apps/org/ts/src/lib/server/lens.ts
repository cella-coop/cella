import { today, type Db } from '@cella/org-db'
import { assembly, lenses } from '@cella/org-circle/api'
import type { Lens } from '@cella/org-circle/models'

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
