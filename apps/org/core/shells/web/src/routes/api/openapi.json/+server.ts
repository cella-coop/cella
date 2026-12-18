import { description } from '#lib/server/described.ts'
import type { RequestHandler } from './$types'

// Every call the shell serves over HTTP, described as OpenAPI 3.1
// (`#lib/server/described.ts`).
export const GET: RequestHandler = async () => Response.json(await description())
