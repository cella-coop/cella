import { item } from '#lib/server/calls.ts'
import { openapi } from '#lib/server/openapi.ts'
import { COOKIE } from '#lib/server/session.ts'
import { served } from '#lib/server/slices.ts'
import type { RequestHandler } from './$types'

// Every call the shell serves over HTTP, described as OpenAPI 3.1, as
// the slice registry mounts them, once, as the server starts.
const described = openapi({ ...served(), item: item.schema }, COOKIE)

export const GET: RequestHandler = () => Response.json(described)
