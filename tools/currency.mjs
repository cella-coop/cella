// A command's request holding an amount carries its currency
// (_corpus/doc/architecture/locales.md, "Money"). Each op's fold gives its
// `cella.amount` columns values from its entry's payload keys, as
// sql-check reads them (`amounted`); each command's request is the
// TypeScript type its handler takes, as `cella check public` reads a public
// one (tools/public.mjs). A request holding a member its op's fold gives
// an amount from, and no `currency` member, is refused, by op, member and
// file: its amount would name no currency, and the fold would book it in
// the coop's base whatever the document's is.

import { read } from './public.mjs'

// The requests holding an amount and no currency, each an error naming
// where it is read, the op, the members and the column each fills.
// `amounts` is op → [{ key, column, fn }], `requests` op → [{ at, members }].
export function uncurrenced(amounts, requests) {
  const out = []
  for (const [op, ks] of amounts) {
    for (const r of requests.get(op) ?? []) {
      const names = Object.keys(r.members)
      const held = ks.filter((k) => names.includes(k.key))
      if (!held.length || names.includes('currency')) {
        continue
      }
      const members = [...new Set(held.map((k) => k.key))]
      const columns = [...new Set(held.map((k) => k.column))]
      out.push(
        `${r.at}: ${op}'s request holds ${members.join(', ')}, which ${held[0].fn} writes into ${columns.join(', ')}, and no currency: add currency, the document's, the coop's base by default, to its request and its payload`,
      )
    }
  }
  return out
}

// Each command's request, by op, as its handler takes it.
export function requests(repo) {
  return read(repo).requests
}
