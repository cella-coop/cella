import type { Class } from './blob.ts'

// A record's attachments socket, as the feat keeping the record declares
// it in its models: the kind its records are named by, which of its own
// powers covers attaching to them, and the retention class its
// attachments ride on (architecture/plugins.md, "Attachments"). Its SQL plugs the
// same by `blob.lets_attach`, which `feat-check` holds equal, the power
// one of its own.
export interface Socket {
  kind: string
  power: string
  class: Class
}

export const attachments = (kind: string, power: string, cls: Class): Socket => ({ kind, power, class: cls })

// A record's Ref, `<kind>/<id>`, as its attachments are tied to it.
export const ref = (socket: Socket, id: string) => `${socket.kind}/${id}`

// A blob attached to a record by its Ref: its name, type and bytes, of
// the class the record's kind takes and about the person it concerns.
export interface Attach {
  record: string
  file: { name: string; type: string; bytes: Uint8Array }
}
