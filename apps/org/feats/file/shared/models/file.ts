import type { Tone } from '@cella/org-ui'

// The retention class of the personal data a file holds, `none` for the
// coop's own: receipts, employment records such as contracts, and
// members' records.
export const classes = ['none', 'expense-receipt', 'payroll', 'profile'] as const
export type Class = (typeof classes)[number]

// Each class's tone: the coop's own at rest, a receipt accent, a payslip
// warning, held longest, and a member's profile positive.
export const classTone: Record<Class, Tone> = { none: 'neutral', 'expense-receipt': 'accent', payroll: 'warning', profile: 'positive' }

// What each class is, in words.
export const kinds: Record<Class, string> = { none: 'the coop’s', 'expense-receipt': 'receipt', payroll: 'employment record', profile: 'personal record' }

// A file the coop keeps, without its bytes: its blob's name, type, size
// and day, and `hash`, their BLAKE3 in hex, null once erased.
export interface File {
  id: string
  blob: string
  class: Class
  subject: string | null
  name: string
  type: string
  size: number
  hash: string | null
  uploader: string
  uploaded: string
}

// A file as the collection lists it: its class in words, as its chip
// shows it, and its retention class.
export interface Listed extends Omit<File, 'class'> {
  class: string
  retention: Class
}

// A file to store, as a form uploads it, of a class and about a subject;
// the coop's own name no subject.
export interface Store {
  class: Class
  subject: string | null
  name: string
  type: string
  bytes: Uint8Array
}

// What storing it came to: the file, the blob it points at and its
// BLAKE3, in hex.
export interface Stored {
  file: string
  blob: string
  class: Class
  subject: string | null
  type: string
  size: number
  hash: string
}
