// A write's field as its `write` form posts it: SvelteKit binds each
// field of a remote form to it by name, `<path>/<form>`, a path of
// letters, digits and `_` alone, so a field's own name, which may hold
// any character, is spelled in them, each `_` doubled and any other
// character but a letter or a digit, or a digit first, as `_` and its
// UTF-16 code in four hex digits, under `f`, each a list (`[]`), so a
// name a form repeats, as a grid's rows, posts each value. `unbound`
// reads the name back.
export function bound(name: string, form: string): string {
  return `f.${spelled(name)}[]/${form}`
}

export function spelled(name: string): string {
  let out = ''
  for (let i = 0; i < name.length; i++) {
    const c = name[i]!
    out += c === '_' ? '__' : /[A-Za-z]/.test(c) || (i > 0 && /[0-9]/.test(c)) ? c : `_${name.charCodeAt(i).toString(16).padStart(4, '0')}`
  }
  return out
}

export function unbound(spelt: string): string {
  return spelt.replace(/__|_([0-9a-f]{4})/g, (_, hex: string | undefined) => (hex ? String.fromCharCode(parseInt(hex, 16)) : '_'))
}

// The field a `write` form's post carries its idempotency key in, bound
// as every field is, so SvelteKit's remote form holds it as its own: no
// command's field, so `fielded` leaves it out, and the shell takes it out
// of what it hands the command.
export const keyField = '$key'

// The fields a `write` form bound to `form` submits, `entries` as its
// `FormData` gives them, by the names the page gave them: a field given
// once its text, one given several times its texts in order. A file, and
// an entry bound to no field of `form`, is none of them, nor is the post's
// key (`keyField`). The record has no prototype, so a field named
// `constructor` or `__proto__` is a field like any other.
export function fielded(entries: Iterable<[string, unknown]>, form: string): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = Object.create(null)
  const tail = `[]/${form}`
  for (const [k, v] of entries) {
    if (typeof v !== 'string' || !k.startsWith('f.') || !k.endsWith(tail)) {
      continue
    }
    const name = unbound(k.slice(2, -tail.length))
    if (name === keyField) {
      continue
    }
    const had = out[name]
    out[name] = had === undefined ? v : [had].flat().concat(v)
  }
  return out
}

// The form a remote form's action posts to, `<hash>/<name>`, which every
// field it binds ends in.
export function formOf(action: string): string {
  const id = decodeURIComponent(action.split('/remote=')[1]?.split('&')[0] ?? '')
  return id.split('/').slice(0, 2).join('/')
}
