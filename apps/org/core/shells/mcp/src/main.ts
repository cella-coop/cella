// `cella mcp`: the MCP shell, run beside an agent on the machine where it
// runs, serving its model the coop's calls as tools over stdio and
// signing each write with the agent's own key, which the operating
// system's keystore keeps. Its server and agent come from `--server` and
// `--agent`, else `CELLA_SERVER` and `CELLA_AGENT`; the keystore is the
// session's Secret Service. It says once, on stderr, which device key it
// signs with, so its operator enrols it; stdout carries JSON-RPC alone.

import { parseArgs } from 'node:util'
import { agent as kept } from './keystore.ts'
import { Server } from './rpc.ts'
import { Session } from './sessions.ts'
import { tools } from './tools.ts'

const { values } = parseArgs({ options: { server: { type: 'string' }, agent: { type: 'string' } }, strict: true })
const server = values.server ?? process.env.CELLA_SERVER ?? ''
const agent = values.agent ?? process.env.CELLA_AGENT ?? ''
if (!/^https?:\/\/[^/]/.test(server) || !agent.includes('@')) {
  process.stderr.write('cella mcp: name the coop’s server, --server https://…, and the agent, --agent <address>\n')
  process.exit(2)
}

const keys = await kept(agent).catch((e: Error) => {
  process.stderr.write(`cella mcp: ${e.message}\n`)
  return process.exit(2)
})
process.stderr.write(`cella mcp: ${agent} signs with device ${keys.device}\n`)
await new Server(new Session(server, agent, keys), tools).serve(process.stdin, process.stdout)
