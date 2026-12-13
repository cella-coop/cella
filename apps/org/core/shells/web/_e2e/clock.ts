// A TEST-ONLY clock, which a scenario alone loads into the built shell
// (`node --import`), never `cella serve`: asked by `CELLA_E2E_CLOCK`, the
// server's `Date.now` stands still at the moment it started and moves
// only when the scenario moves it, by a POST to `/_e2e/clock?by=<seconds>`
// that the server answers once its clock has moved, before any request
// the scenario makes after it. A room's idleness
// (`#lib/server/leases.ts`) is then a state the scenario sets, never a
// wait the box's load can outrun or stretch: no browser goes idle while
// the scenario looks away, and every browser it means to be away is.

import http from 'node:http'

if (process.env.CELLA_E2E_CLOCK) {
  let now = Date.now()
  Date.now = () => now
  const emit = http.Server.prototype.emit as (this: http.Server, event: string, ...args: unknown[]) => boolean
  http.Server.prototype.emit = function (this: http.Server, event: string, ...args: unknown[]) {
    if (event === 'request') {
      const [req, res] = args as [http.IncomingMessage, http.ServerResponse]
      const url = new URL(req.url ?? '/', 'http://clock')
      if (req.method === 'POST' && url.pathname === '/_e2e/clock') {
        now += Number(url.searchParams.get('by')) * 1000
        res.writeHead(204).end()
        return true
      }
    }
    return emit.call(this, event, ...args)
  } as typeof http.Server.prototype.emit
}
