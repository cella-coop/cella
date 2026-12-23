import type { Db } from '@cella/org-db'
import { assembly, catalogue, circles } from '@cella/org-circle/api'
import { inForce, offered } from '@cella/org-policy/api'
import * as templates from '../../shared/models/templates/index.ts'
import { founded, installed } from '../drivers/pg/templated.ts'

// The template of `p` as the coop adopts it later by one motion of its
// root circle (index.md, "Templates"): generated on the form's defaults
// and the build's catalogue, then expanded against the coop's state, the
// form its founding names, the root's policies in force, its circles and
// the feats it installed; or why it makes none.
export async function templated(db: Db, p: templates.Parameters): Promise<{ template: templates.Template } | { refused: templates.Refused }> {
  const made = templates.generate(p, { defaults: await offered(db, p.form), catalogue: await catalogue(db) })
  if ('refused' in made) {
    return made
  }
  const root = await assembly(db)
  if (!root) {
    return { refused: { reason: 'the coop is not founded yet', fix: 'Found it from the template instead.' } }
  }
  return templates.expand(made.template, { form: await founded(db), policies: await inForce(db, root), circles: await circles(db), installed: await installed(db) })
}
