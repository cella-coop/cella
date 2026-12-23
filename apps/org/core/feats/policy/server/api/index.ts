// The register's reads and the writes a motion's handlers run in its
// transaction, each over the pg driver, which what calls it calls by
// name; its one command, its part of a founding, which the founding runs
// in its own; and its slice, which the shell mounts.
import type { Deps } from '@cella/org-db'
import * as founds from '../handlers/found.ts'
import { postgres } from '../drivers/pg/found.ts'
import type { Found } from '../../shared/models/index.ts'

export { against } from '../drivers/pg/replay.ts'
export { adopting, defaults, departures, ending, forms, inForce, inOrder, leftBy, offered, register, sentences, standing } from '../drivers/pg/policy.ts'
export { slice } from './slice.ts'

type Asked = { atomic?: boolean }

export const found = (items: Found[], deps: Deps, o: Asked = {}) => founds.found(items, deps, postgres, o)
// Policy's part of a founding, whose state and payload the founding's
// write runs inside its own.
export const founding = (input: Found) => founds.founding(input, postgres)
