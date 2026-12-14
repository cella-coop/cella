// The retention class of the personal data a blob holds, `none` for the
// coop's own: receipts, employment records such as contracts, and
// members' records.
export const classes = ['none', 'expense-receipt', 'payroll', 'profile'] as const
export type Class = (typeof classes)[number]

// The part of the blob table each class keeps its blobs in, which names
// its personal columns in `cella.personal`.
export const parts: Record<Class, string> = { none: 'shared', 'expense-receipt': 'receipt', payroll: 'contract', profile: 'record' }

// The most a blob may hold, as `blob.largest()` says: 10 MiB.
export const largest = 10 * 1024 * 1024

// A blob to store, as a form uploads it, of a class and about a subject;
// the coop's own names no subject.
export interface Store {
  class: Class
  subject: string | null
  name: string
  type: string
  bytes: Uint8Array
}

// What storing it came to: the blob and its BLAKE3, in hex.
export interface Stored {
  blob: string
  class: Class
  subject: string | null
  type: string
  size: number
  hash: string
}

// What attaching it came to: the blob stored, tied to a record by its Ref
// in the record's circle.
export interface Attached extends Stored {
  attachment: string
  record: string
  circle: string
}

// A blob as the record holding it shows it, without its bytes: `hash` is
// their BLAKE3 in hex, null once erased; the attachment and the record it
// ties the blob to, where one does.
export interface Held {
  id: string
  name: string
  type: string
  size: number
  hash: string | null
  uploader: string
  uploaded: string
  attachment: string | null
  record: string | null
}

// One attachment of a record, as its attachments socket lists it.
export interface Attachment {
  id: string
  blob: string
  name: string
  type: string
  size: number
  uploader: string
  uploaded: string
  erased: boolean
}
