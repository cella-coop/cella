import { query } from '$app/server'
import { embeddable as offering, embedded as resolving } from '#lib/server/calls.ts'
import { served } from './serve.ts'

// A Ref a body embeds, resolved as its reader, as the embed socket draws
// it once its block mounts.
export const embedded = query(resolving.schema, (arg) => served((db) => resolving.run(db, arg)))

// The records an embed's picker offers of a kind, read once it opens.
export const embeddable = query(offering.schema, (arg) => served((db) => offering.run(db, arg)))
