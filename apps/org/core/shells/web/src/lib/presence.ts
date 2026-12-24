import type { At, Present } from '@cella/org-ui'

// A record page's presence stream, server-sent events of who else is on
// it (`/<collection>/<id>/presence`).
const stream = (at: At) => `/${at.name}/${encodeURIComponent(at.id)}/presence`

// What the page says of its presence, `here`, `point` or `caret`, posted
// to its stream's own address rather than by a remote command, so the
// signal its state hands it aborts it as the browser leaves the page;
// refused, it throws.
async function say(at: At, said: 'here' | 'point' | 'caret', body: object, signal: AbortSignal) {
  const res = await fetch(`${stream(at)}/${said}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })
  if (!res.ok) {
    throw new Error(`${said} refused (${res.status})`)
  }
}

// How a record's page is present on it, but how it reads the record
// again, which is the page's own.
export const presence = (at: () => At, again: () => unknown): Present => ({
  at,
  stream,
  // As the page's document marks it from its first byte (`app.html`).
  leaving: () => document.documentElement.hasAttribute('data-leaving'),
  here: (at, signal) => say(at, 'here', {}, signal),
  point: (at, p, signal) => say(at, 'point', p, signal),
  caret: (at, c, signal) => say(at, 'caret', { caret: c }, signal),
  again,
})
