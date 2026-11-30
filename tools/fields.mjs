// fields: the rule "A field socket names only core's field types" (AGENTS.md,
// "Placement"; architecture.md, "Custom fields"). A feat's records take
// custom fields through a field socket, `fields(kind, types)` from core
// field's models, in its own models: its kind written as a word and its
// types as a list of words, each one of core's, which core field's
// `types` lists. A socket naming another type, or its kind or types by
// anything but words, is refused, so what a feat accepts is read from its
// source as the field store will hold it.

// Core's field types, as core field's models list them.
export const coreTypes = (source) => {
  const m = /export const types = \[([^\]]*)\]/.exec(source)
  return m ? [...m[1].matchAll(/'([a-z]+)'/g)].map((t) => t[1]) : []
}

// What is wrong with each field socket a models file declares, by `file`
// and its `text`: none where it imports no `fields` from core field.
export function socketed(file, text, types) {
  if (!/import\s*\{[^}]*\bfields\b[^}]*\}\s*from\s*'@cella\/org-field\/models'/.test(text)) {
    return []
  }
  const problems = []
  for (const call of text.matchAll(/\bfields\s*\(([^)]*)\)/g)) {
    const m = /^\s*'([a-z][a-z0-9-]*)'\s*,\s*\[((?:\s*'[a-z]+'\s*,?)+)\]\s*$/.exec(call[1])
    if (!m) {
      problems.push(`${file}: a field socket names its kind and its types as words, fields('tasks', ['text', 'date']): \`fields(${call[1].trim()})\` (architecture.md, "Custom fields")`)
      continue
    }
    const named = [...m[2].matchAll(/'([a-z]+)'/g)].map((t) => t[1])
    for (const t of named.filter((t) => !types.includes(t))) {
      problems.push(`${file}: a field socket names only core's field types, ${types.join(', ')}; ${t} is none of them (architecture.md, "Custom fields")`)
    }
  }
  return problems
}
