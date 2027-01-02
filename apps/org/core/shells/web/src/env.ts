import { defineEnvVars } from '@sveltejs/kit/env'

// A setting that is a whole number above zero.
function whole(v: string, name: string): number {
  const n = Number(v)
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`${name} is a whole number above zero, not ${v}`)
  }
  return n
}

// The server's settings. The database is found by the PG* variables, as
// `cella serve` sets them, or by DATABASE_URL.
export const variables = defineEnvVars({
  CELLA_DEV: {
    description:
      'Dev mode: "1" lets the sign-in page offer the fixture members, whose TEST-ONLY device keys the browser derives. `cella serve` and `cella preview serve` set it; `cella serve --prod` and nothing else must not.',
    schema: (v) => v === '1',
  },
  CELLA_DEMO: {
    description:
      'Demo mode: "1" lets a production build\'s sign-in offer the fixture members, each marked as a demo member, whose TEST-ONLY device keys the browser derives, and puts the demo\'s banner on every page. `cella serve --prod --demo` and the NixOS module\'s demo option set it, on a demo scope alone: never a real org\'s.',
    schema: (v) => v === '1',
  },
  CELLA_DEMO_IDLE: {
    description:
      "A visitor's copy of the demo, as `cella demo serve` starts each: how many seconds with no request before the copy resets, which the demo's banner counts down beside its Reset now. Unset, a demo that is no visitor's copy, with neither.",
    schema: (v) => (v ? whole(v, 'CELLA_DEMO_IDLE') : 0),
  },
  CELLA_DEMO_LIFETIME: {
    description:
      "A visitor's copy of the demo, now a room: how many seconds it may run, however busy, once its first member signs in, which `cella demo serve` passes from its own `--lifetime` so this process, not the front, decides when that clock starts (`#lib/server/leases.ts`'s first grant); the banner counts the room's lifetime down from then. Unset, no such lifetime.",
    schema: (v) => (v ? whole(v, 'CELLA_DEMO_LIFETIME') : 0),
  },
  CELLA_DEMO_JOIN: {
    description:
      "A visitor's copy of the demo, now a room: the join code its link carries, which `cella demo serve` makes afresh for each copy and never logs, so the banner can offer Share this copy. Unset, no such link.",
    schema: (v) => v || '',
  },
  CELLA_DEMO_BROWSER_IDLE: {
    description:
      "A visitor's room: how many seconds a browser in it may go unseen before `#lib/server/leases.ts` forgets it and frees the fixture member it leased, as `cella demo serve`'s own `--browser-idle` agrees. Unset, 900 (fifteen minutes).",
    schema: (v) => (v ? whole(v, 'CELLA_DEMO_BROWSER_IDLE') : 0),
  },
  CELLA_SESSION_KEY_FILE: {
    description: 'The 32-byte key the server MACs its sessions with. Unset, a fresh key per process, whose sessions end with it.',
    schema: (v) => v || undefined,
  },
  CELLA_PATIENCE: {
    description: "How many seconds a write waits for each signature from the member's device before it fails. Unset, 60.",
    schema: (v) => (v ? whole(v, 'CELLA_PATIENCE') : 60),
  },
  CELLA_PENDING: {
    description: 'How many writes the server lets wait on a signature at once, across everyone; a person has at most three of them. Unset, 64.',
    schema: (v) => (v ? whole(v, 'CELLA_PENDING') : 64),
  },
  CELLA_DUE: {
    description:
      'The writes due: unset, the server closes, as the scope, each motion still open past its deadline as it starts and every minute after; "0" makes none, as the end-to-end scenarios\' servers run, so a motion a scenario leaves open stays open (index.md, "Due writes"). A demo\'s server (`CELLA_DEMO`) makes none whatever it says.',
    schema: (v) => v !== '0',
  },
  CELLA_RELEASE: {
    description:
      'The commit of cella this server runs, which `/_cella/release` answers to anyone, so `cella release deploy` reads what a host runs from what runs. The NixOS module sets it; unset, `unknown`.',
    schema: (v) => v || 'unknown',
  },
  DATABASE_URL: {
    description: 'The database, when not found by the PG* variables.',
    schema: (v) => v || undefined,
  },
})
