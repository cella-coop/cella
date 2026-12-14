import { done, single, type Deps, type Done } from '@cella/org-db'
import * as documentApi from '@cella/org-document/api'
import type { Open } from '../ports/index.ts'

// Document's generation, called with one item, answering its write's
// outcome: an effect writes one item at a time.
const generate = single(documentApi.generate)

// What follows a policy's adoption or ending: each document generated
// from the policies of its circle, as the statutes are from the root
// circle's, is generated anew by the document feat's write, a write of
// its own signed by whoever signed the adoption or the ending and citing
// the motion, from the policies in force on the day the adopted policy
// applies or the ended one ends. A circle no document is generated from
// makes no write.
export async function changed(request: unknown, deps: Deps, open: Open): Promise<Done[]> {
  const { motion, n } = request as { motion: string; n: number }
  const out: Done[] = []
  for (const r of await open(deps.db).generated(`${motion}/${n}`)) {
    const input = { document: r.document, motion, day: r.day }
    out.push(done('document:document:generate', await generate(input, deps)))
  }
  return out
}
