import { choice } from './choice.ts'
import type { Db } from '@cella/org-db'
import type { OnMotion, OnProposal, Weigher, Weighing } from '../../../shared/models/consideration.ts'

// Where a proposal stands by a motion that weighed it: weighing while the
// motion is open; adopted where the proposal names it as the motion that
// adopted it; else not adopted.
const outcome = `CASE WHEN m.closed IS NULL THEN 'weighing' WHEN p.motion = c.motion THEN 'adopted' ELSE 'not adopted' END`

// The proposals a motion weighs, the one it adopts first, each at the
// revision it weighs, with that revision's text; a proposal or a revision
// the reader may not read shows no title and no text.
export async function weighed(db: Db, motion: string): Promise<Weighing[]> {
  const { rows } = await db.query<Weighing>(
    `SELECT c.motion || '/' || c.proposal AS id, c.motion, c.proposal, c.revision, p.title, c.adopts, ${outcome} AS outcome,
            to_char(c.considered, 'YYYY-MM-DD') AS considered, coalesce(r.note, '') AS note, to_char(r.revised, 'YYYY-MM-DD') AS revised,
            r.canonical::json AS canonical, (SELECT l.n FROM proposal.latest l WHERE l.proposal = c.proposal) AS latest
     FROM motion_proposal.considered c
     JOIN motion.motion m ON m.id = c.motion
     LEFT JOIN proposal.proposal p ON p.id = c.proposal
     LEFT JOIN proposal.revision r ON r.proposal = c.proposal AND r.n = c.revision
     WHERE c.motion = $1
     ORDER BY c.adopts DESC, length(c.proposal), c.proposal`,
    [motion],
  )
  return rows
}

// The proposals a motion may weigh, by their latest revision: each open,
// weighed by no motion still open, as `p-3@2: its title`. A motion's New
// form offers them to adopt, and an open choice's page to weigh among
// the others, but those it weighs already.
export async function offered(db: Db, motion: string | null = null): Promise<{ value: string; label: string }[]> {
  const { rows } = await db.query<{ value: string; label: string }>(
    `SELECT l.id AS value, l.id || ': ' || p.title AS label
     FROM proposal.proposal p JOIN proposal.latest l ON l.proposal = p.id
     WHERE p.state = 'open'
       AND NOT EXISTS (SELECT FROM motion_proposal.weighing w WHERE w.proposal = p.id AND w.motion IS DISTINCT FROM $1)
       AND NOT EXISTS (SELECT FROM motion_proposal.considered c WHERE c.proposal = p.id AND c.motion = $1)
     ORDER BY length(p.id), p.id`,
    [motion],
  )
  return rows
}

// A motion's page: what it weighs, and while it is an open choice and no
// stance is given, what the reader, seated in its circle, may have it
// weigh among the others.
export async function onMotion(db: Db, motion: string): Promise<OnMotion | null> {
  const { rows } = await db.query<{ open: boolean }>(
    `SELECT m.closed IS NULL AND NOT EXISTS (SELECT FROM motion.vote v WHERE v.motion = m.id)
            AND circle_person.sits_in(cella.reader(), m.circle, cella.verdict_date())
            AND EXISTS (SELECT FROM motion.action a WHERE a.motion = m.id AND a.kind = 'choice') AS open
     FROM motion.motion m WHERE m.id = $1`,
    [motion],
  )
  if (!rows[0]) {
    return null
  }
  const open = rows[0].open
  return { weighed: await weighed(db, motion), offered: open ? await offered(db, motion) : [], open, choice: await choice(db, motion) }
}

// A proposal's page: every motion that weighed it, newest first, with
// where it stood by each.
export async function onProposal(db: Db, proposal: string): Promise<OnProposal> {
  const { rows } = await db.query<Weigher>(
    `SELECT c.motion || '/' || c.proposal AS id, c.motion, c.proposal, c.revision, p.title, c.adopts, ${outcome} AS outcome,
            to_char(c.considered, 'YYYY-MM-DD') AS considered, m.title AS "motionTitle",
            to_char(m.deadline, 'YYYY-MM-DD') AS deadline, to_char(m.closed, 'YYYY-MM-DD') AS closed
     FROM motion_proposal.considered c
     JOIN motion.motion m ON m.id = c.motion
     JOIN proposal.proposal p ON p.id = c.proposal
     WHERE c.proposal = $1
     ORDER BY m.proposed DESC, length(m.id) DESC, m.id DESC`,
    [proposal],
  )
  return { weighed: rows }
}

// Each proposal's stage, beside its state: under consideration while an
// open motion weighs it, and the motion weighing it.
export const stages = `SELECT p.id,
    CASE WHEN p.state = 'open' AND w.motion IS NOT NULL THEN 'considering' ELSE p.state END AS stage,
    w.motion AS weighing
  FROM proposal.proposal p
  LEFT JOIN LATERAL (SELECT x.motion FROM motion_proposal.weighing x WHERE x.proposal = p.id ORDER BY x.motion LIMIT 1) w ON true`
