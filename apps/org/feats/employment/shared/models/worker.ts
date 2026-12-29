import { attachments, ref, type Attachment } from '@cella/org-blob/models'

export const contracts = ['permanent', 'fixed-term', 'apprenticeship'] as const
export type Contract = (typeof contracts)[number]

// Each contract in words.
export const terms: Record<Contract, string> = { permanent: 'Permanent', 'fixed-term': 'Fixed-term', apprenticeship: 'Apprenticeship' }

// An employment as the feat reads it, member or not, with the name of the
// person who holds it; `id` is their address.
// Their time a week is in hours; a contract runs from `start` to `until`,
// both included, and a permanent one until they leave.
export interface Worker {
  id: string
  address: string
  name: string
  job: string
  contract: Contract
  start: string
  until: string | null
  hours: number
  hired: string
  // Whether they are employed on the scope's day.
  employed: boolean
}

// A hire, as its write names it: time a week in whole minutes, since a
// signed request holds integers only, and the first device it enrols.
export interface Hire {
  worker: string
  name: string
  job: string
  contract: Contract
  start: string
  until?: string
  minutes: number
  // The worker's first device: the public key in hex their device made,
  // whose private key never leaves it, and the label they gave it.
  key: string
  label: string
  // The circle they work in, of which the hire makes them a member: any
  // but the root circle.
  working: string
}

export interface Hired {
  worker: string
  job: string
  contract: Contract
  start: string
  until: string | null
  minutes: number
  hired: string
  key: string
  working: string
  // The circle membership the hire made, as core's fold reads it.
  members: { joined: { seat: number; circle: string; member: string }[] }
}

// A leaving, as its write names it: the worker and their contract's last
// day.
export interface End {
  worker: string
  until: string
}

// What a leaving wrote: the last day, and the circle membership the hire
// gave that it ended on the day after, none where none ran past it.
export interface Ended {
  worker: string
  until: string
  members: { parted: { seat: number; until: string }[] }
}

// A person's employment on their page, if they hold one, and the
// employment records attached to them, read behind the worker's own read.
export interface Employment {
  worker: Worker | null
  attachments?: Attachment[]
}

// A worker's attachments socket: their records, `workers/<address>`, take
// attachments of class payroll about them, which whoever holds
// hire-worker over their circle attaches by core blob's own command
// (architecture/plugins.md, "Attachments"). `server/drivers/pg/007-attach.sql` plugs it.
export const socket = attachments('workers', 'hire-worker', 'payroll')

// A worker's record as a Ref names it, which their attachments are tied
// to: `workers/<address>`.
export const workerRef = (address: string) => ref(socket, address)
