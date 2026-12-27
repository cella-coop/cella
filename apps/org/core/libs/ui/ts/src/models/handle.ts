// What every handle this library makes, a view's, a tab's and a socket's,
// is an instance of: a class with a private field, which only a
// constructor handed `mint` sets, and no literal or copy carries. So the
// type check refuses a handle a slice writes by hand or rebuilds from
// another's parts, `{ ...people, name: 'foreign' }` among them, since a
// class with a private field is nominal, and what takes a handle refuses,
// at run time, one this library did not make, and one it made of another
// kind, a socket cast to a collection's handle among them (`minted`). No
// barrel exports this module, so no slice reaches `mint` or the class
// (_corpus/doc/architecture/axioms.md, "IV. Composition").
export const mint: unique symbol = Symbol('handle')

export class Handle {
  // What a handle of this class is called where one of another kind is
  // refused in its place.
  static readonly kind: string = 'handle'

  readonly #minted = true

  constructor(key: typeof mint) {
    if (key !== mint) {
      throw new Error("a handle is made only by core's constructors: import it from its owner's bindings")
    }
  }

  static made(value: unknown): value is Handle {
    return typeof value === 'object' && value !== null && #minted in value
  }
}

// A class of handle, by which `minted` judges a handle's kind.
export type Kind = (abstract new (...args: never[]) => Handle) & { readonly kind: string }

// The handle itself, refused where this library did not make it, or made
// it of a kind but those named, each naming what it is and what to import
// instead. Every handle is frozen, so its prototype, and with it its class,
// is the one its constructor gave it.
export function minted<H>(value: H, what: string, ...kinds: Kind[]): H {
  if (!Handle.made(value)) {
    throw new Error(`${what} is no handle core made, but one written by hand or copied from another's parts: import its handle from its owner's bindings`)
  }
  if (!kinds.some((kind) => value instanceof kind)) {
    const is = (value.constructor as Kind).kind
    const wanted = kinds.map((kind) => kind.kind).join(' or ')
    throw new Error(`${what} is a ${is} core made, not a ${wanted}: pass the ${wanted} its owner's bindings export, never a handle cast to its type`)
  }
  return value
}
