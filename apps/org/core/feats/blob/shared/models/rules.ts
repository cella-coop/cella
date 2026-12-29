import { rule } from '@cella/org-models'

// Blob's rules, declared once as data (architecture/record-changes.md, "Rules, enforced
// twice"). Its guard in `server/drivers/pg/` is the authority, run by the notary; its
// driver lists it and compiles each rule to the `WHEN` it refuses under,
// and its conformance test holds the two equal.

// What `blob.attaches` judges: the kind of the record the payload names,
// null where none plugs the attachments socket, and the attachment the
// write left tying its blob to that record in the record's circle, null
// where it left none; and what its words name, the kind as the payload's
// record names it, the blob by its id and what `blob.stored` finds wrong
// with it.
export interface Attaching {
  kind: string | null
  blob: string | null
  flaw: string | null
  socket: string | null
  attached: string | null
}

const attach = 'blob:attachment:attach'

// In the order the guard tries them: the first that refuses says why.
export const rules = [
  rule<Attaching>({
    on: attach,
    when: (s) => s.socket.exists(),
    refuse: { reason: 'the record takes no attachments, or there is no such record of kind {kind}', fix: 'Attach to a record there is whose feat plugs the attachments socket.' },
  }),
  rule<Attaching>({
    on: attach,
    when: (s) => s.attached.exists(),
    refuse: { reason: 'the blob {blob} is not attached to the record in its circle', fix: 'Attach it with this write.' },
  }),
  rule({
    on: attach,
    sqlOnly: 'blob.stored, its last WHEN: the blob was uploaded by this write, of the class the record\'s kind takes, about the person it concerns',
    refuse: { reason: 'the blob {blob} was not uploaded by this write as the record\'s ({flaw})', fix: 'Upload it with this write, of the class its kind takes, about the person it concerns.' },
  }),
]
