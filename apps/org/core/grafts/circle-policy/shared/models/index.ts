export * from './evolve.ts'

// What adopting or ending a policy did to the mandates and rights: the
// mandate its policy grants or ended, none for a policy of another kind;
// the right an adopted right policy gives, by its id, none for a policy
// of another kind, which an end leaves unsaid; the disclosure an adopted
// rule made and the first human-only command it made, by their ids,
// unsaid where it made none; and every mandate the write revoked, down
// the provenance tree from the one it ended or replaced, that one first.
export interface Granted {
  mandate: number | null
  right?: number | null
  disclosure?: number
  human_only?: number
  revoked: number[]
}

// A mandate's policy as its page reads it: the sentence it reads as, from
// the register, and the motion that adopted it, none for one the founding
// adopted with no motion.
export interface Worded {
  policy: string
  sentence: string
  motion: string | null
}
