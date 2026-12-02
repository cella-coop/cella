import { query } from '$app/server'
import { item as call } from '#lib/server/calls.ts'
import { borrowing } from './serve.ts'

// An item with each extension's data on it, as the `[collection]/[id]`
// page reads it, each of its reads on a connection of its own.
export const item = query(call.schema, (arg) => borrowing((borrow, who) => call.read(borrow, arg, who)))
