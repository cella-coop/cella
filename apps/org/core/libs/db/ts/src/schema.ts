// A Standard Schema (standardschema.dev, version 1): what a call declares
// of its argument, which every transport validates it by before the call
// runs, as SvelteKit's remote functions take it, so nothing reaches a
// slice unvalidated. Beside its `validate` it may declare its shape as
// JSON Schema, draft 2020-12, as the Standard JSON Schema has it
// (`jsonSchema`), which a transport describes the call by.
export interface Schema<T> {
  readonly '~standard': {
    readonly version: 1
    readonly vendor: string
    readonly validate: (value: unknown) => { value: T } | { issues: { message: string; path?: PropertyKey[] }[] }
    readonly types?: { readonly input: T; readonly output: T }
    readonly jsonSchema?: { readonly input: (options: { readonly target: string }) => Shape; readonly output: (options: { readonly target: string }) => Shape }
  }
}

// A JSON Schema, draft 2020-12.
export type Shape = { readonly [key: string]: unknown }

// The `jsonSchema` of a schema whose input and output are one shape.
export const shaped = (s: Shape) => ({ input: () => s, output: () => s })

// The JSON Schema `schema` declares of what it takes; a schema that
// declares none cannot be described, and throws.
export function shape(schema: Schema<unknown>): Shape {
  const declared = schema['~standard'].jsonSchema
  if (!declared) {
    throw new Error(`a schema of ${schema['~standard'].vendor} declares no JSON Schema beside its validate`)
  }
  return declared.input({ target: 'draft-2020-12' })
}

// Whether `text` holds at most `most` characters, each a Unicode code
// point, as JSON Schema's `maxLength` and Postgres count them, never a
// UTF-16 unit, so an emoji is one: counted only where its UTF-16 length
// leaves it in doubt.
export function within(text: string, most: number): boolean {
  if (text.length <= most) {
    return true
  }
  if (text.length > 2 * most) {
    return false
  }
  let n = 0
  for (const _ of text) {
    if (++n > most) {
      return false
    }
  }
  return true
}

// An object of the texts `keys` names, each at most `most` characters,
// and nothing else.
export function texts<K extends string>(keys: readonly K[], most = 4096): Schema<Record<K, string>> {
  return {
    '~standard': {
      version: 1,
      vendor: 'cella',
      validate(value) {
        if (typeof value !== 'object' || value === null || Array.isArray(value)) {
          return { issues: [{ message: `expected an object of ${keys.join(', ')}` }] }
        }
        const given = value as Record<string, unknown>
        const issues = [
          ...keys.flatMap((k) =>
            typeof given[k] !== 'string'
              ? [{ message: `${k} is a text`, path: [k] }]
              : !within(given[k] as string, most)
                ? [{ message: `${k} is at most ${most} characters`, path: [k] }]
                : [],
          ),
          ...Object.keys(given)
            .filter((k) => !(keys as readonly string[]).includes(k))
            .map((k) => ({ message: `${k} is not asked for`, path: [k] })),
        ]
        return issues.length ? { issues } : { value: Object.fromEntries(keys.map((k) => [k, given[k]])) as Record<K, string> }
      },
      jsonSchema: shaped({
        type: 'object',
        properties: Object.fromEntries(keys.map((k) => [k, { type: 'string', maxLength: most }])),
        required: [...keys],
        additionalProperties: false,
      }),
    },
  }
}
