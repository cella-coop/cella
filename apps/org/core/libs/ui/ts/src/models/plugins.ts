import type { Component } from 'svelte'
import { Handle, mint, minted } from './handle.ts'

// A place a host's page offers for other feats to fill, declared in the
// host's models: its feat, its name, and the props each plug is drawn
// with. A plug is keyed by the socket itself, an import, never by a
// string (architecture/plugins.md, "How a plugin acts"). Only `socket` makes one,
// and `plug` refuses one written by hand or copied (`./handle.ts`).
class Socket<P extends Record<string, any> = Record<string, never>> extends Handle {
  static override readonly kind = 'socket'
  readonly feat: string
  readonly name: string
  // Never set: it carries the props' type to the plugs that fill it.
  declare readonly props?: P

  constructor(key: typeof mint, feat: string, name: string) {
    super(key)
    this.feat = feat
    this.name = name
    Object.freeze(this)
  }
}

export type { Socket }

export const socket = <P extends Record<string, any> = Record<string, never>>(feat: string, name: string): Socket<P> => new Socket<P>(mint, feat, name)

// What fills a socket: the owner's component, drawn with the socket's
// props, and what to call it where the host lists its plugs; and, once
// the root holds it, the feat that owns it, whose own part of a record
// the host passes it (architecture/plugins.md, "How a plugin acts").
export interface Plug<P extends Record<string, any> = any> {
  socket: Socket<P>
  component: Component<P>
  label?: string
  owner?: string
}

// What a feat offers a socket it never names, in its `./bindings`: its
// component, drawn with props in core's types and its own, and what to
// call it. Another slice imports the offer, never the component, and a
// plugin or a graft ties it to a host's socket that draws it with those
// props, `plug(socket, offer)` (architecture/code.md, "The client's api").
export interface Offer<P extends Record<string, any> = any> {
  readonly offer: Component<P>
  readonly label?: string
}

export const offer = <P extends Record<string, any>>(component: Component<P>, label?: string): Offer<P> =>
  label === undefined ? { offer: component } : { offer: component, label }

const isOffer = <P extends Record<string, any>>(part: Component<P> | Offer<P>): part is Offer<P> => typeof part === 'object' && part !== null && 'offer' in part

export function plug<P extends Record<string, any>>(socket: Socket<P>, offered: Offer<P>): Plug<P>
export function plug<P extends Record<string, any>>(socket: Socket<P>, component: Component<P>, label?: string): Plug<P>
export function plug<P extends Record<string, any>>(socket: Socket<P>, part: Component<P> | Offer<P>, label?: string): Plug<P> {
  minted(socket, 'the socket a plug fills', Socket)
  const component: Component<P> = isOffer(part) ? part.offer : part
  const named = isOffer(part) ? part.label : label
  return named === undefined ? { socket, component } : { socket, component, label: named }
}

// A plugin's client side: its name, `<owner>-<host>`, and its plugs.
export interface Tie {
  name: string
  plugs: Plug[]
}

// The plugs every tie offers, keyed by socket, as the root holds them,
// each knowing its owner, its tie's first feat; refused, as the shell loads, where a tie is not named `<owner>-<host>`,
// two share a name, or a plug fills a socket its tie's host does not
// declare.
export type Plugs = ReadonlyMap<Socket<any>, readonly Plug[]>

export function plugging(ties: readonly Tie[]): Plugs {
  const out = new Map<Socket<any>, Plug[]>()
  const named = new Set<string>()
  for (const tie of ties) {
    const [owner, host, ...rest] = tie.name.split('-')
    if (!owner || !host || rest.length || owner === host) {
      throw new Error(`the plugin ${tie.name} is not named <owner>-<host>, two feats`)
    }
    if (named.has(tie.name)) {
      throw new Error(`two plugins are named ${tie.name}`)
    }
    named.add(tie.name)
    for (const p of tie.plugs) {
      if (p.socket.feat !== host) {
        throw new Error(`${tie.name} plugs into ${p.socket.feat}'s socket ${p.socket.name}; a plugin plugs only into its host's, ${host}'s`)
      }
      out.set(p.socket, [...(out.get(p.socket) ?? []), { ...p, owner }])
    }
  }
  return out
}
