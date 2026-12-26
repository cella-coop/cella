// fields: the rule "A field socket names only core's field types, and one
// of its own feat's powers" (architecture/plugins.md, "Custom fields").
// A feat's records take custom fields through a field
// socket, `fields(kind, types, power)` from core field's models, in its
// own models: its kind and its power written as words and its types as a
// list of words, each one of core's, which core field's `types` lists.
// Its SQL plugs the same socket by `field.lets_fields(kind, types, power,
// holder, owner)`, as itself, naming the same types, and the power is its
// own. A socket naming another type, its kind, types or power by anything
// but words, another feat's power, a socket its SQL does not plug, a plug
// naming other types than its socket and a plug its models do not declare
// are refused, so what a feat accepts, and who sets it, is
// read from its source as the field store will hold it.

// Core's field types, as core field's models list them.
export const coreTypes = (source) => {
  const m = /export const types = \[([^\]]*)\]/.exec(source)
  return m ? [...m[1].matchAll(/'([a-z]+)'/g)].map((t) => t[1]) : []
}

// Each field socket a models file declares, by `file` and its `text`, and
// what is wrong with each: none where it imports no `fields` from core
// field.
export function socketed(file, text, types) {
  if (!/import\s*\{[^}]*\bfields\b[^}]*\}\s*from\s*'@cella\/org-field\/models'/.test(text)) {
    return { sockets: [], problems: [] }
  }
  const sockets = []
  const problems = []
  for (const call of text.matchAll(/\bfields\s*\(((?:[^()[\]]|\[[^\]]*\])*)\)/g)) {
    const m = /^\s*'([a-z][a-z0-9-]*)'\s*,\s*\[((?:\s*'[a-z]+'\s*,?)+)\]\s*,\s*'([a-z][a-z-]*)'\s*$/.exec(call[1])
    if (!m) {
      problems.push(`${file}: a field socket names its kind, its types and one of its own feat's powers as words, fields('tasks', ['text', 'date'], 'edit-task'): \`fields(${call[1].trim()})\` (architecture/plugins.md, "Custom fields")`)
      continue
    }
    const named = [...m[2].matchAll(/'([a-z]+)'/g)].map((t) => t[1])
    for (const t of named.filter((t) => !types.includes(t))) {
      problems.push(`${file}: a field socket names only core's field types, ${types.join(', ')}; ${t} is none of them (architecture/plugins.md, "Custom fields")`)
    }
    sockets.push({ file, kind: m[1], types: named, power: m[3] })
  }
  return { sockets, problems }
}

// What is wrong with a feat's field sockets and its plugs: `feat` its
// name, `sockets` what its models declare, `plugs` every
// `field.lets_fields` the SQL makes, its types as words, `powers` every
// row of cella.power it registers.
export function plugged(feat, sockets, plugs, powers) {
  const problems = []
  const own = plugs.filter((p) => p.owner === feat)
  for (const s of sockets) {
    const plug = own.find((p) => p.kind === s.kind && p.power === s.power)
    const list = (types) => `ARRAY[${types.map((t) => `'${t}'`).join(', ')}]`
    if (!plug) {
      problems.push(`${s.file}: ${feat} declares a field socket for ${s.kind} by ${s.power}, which its SQL does not plug: field.lets_fields('${s.kind}', ${list(s.types)}, '${s.power}', '<${feat}>.holding(text)', '${feat}') (architecture/plugins.md, "Custom fields")`)
    } else if ((plug.types ?? []).join() !== s.types.join()) {
      problems.push(`${plug.at ?? feat}: ${feat} plugs the field socket for ${s.kind} with ${list(plug.types ?? [])}, and its models accept ${list(s.types)}: a plug names its socket's types (architecture/plugins.md, "Custom fields")`)
    }
    // Its own: one its SQL registers in cella.power. Another feat's is
    // refused naming whose it is, and one no slice registers, as
    // file-record, a mandate an org grants, naming that none does.
    const others = [...new Set(powers.filter((p) => p.power === s.power && p.owner !== feat).map((p) => p.owner))]
    if (!powers.some((p) => p.power === s.power && p.owner === feat)) {
      problems.push(
        others.length
          ? `${s.file}: a field socket names one of its own feat's powers: ${s.power} is ${others.join(' and ')}'s, not ${feat}'s (architecture/plugins.md, "Custom fields")`
          : `${s.file}: a field socket names one of its own feat's powers, one its SQL registers: no slice registers ${s.power}; register it for one of ${feat}'s ops in cella.power, or name one ${feat} does (architecture/plugins.md, "Custom fields")`,
      )
    }
  }
  for (const p of own.filter((p) => !sockets.some((s) => s.kind === p.kind && s.power === p.power))) {
    problems.push(`${p.at ?? feat}: ${feat} plugs the field socket for ${p.kind} by ${p.power}, which its models declare as no socket: fields('${p.kind}', [...], '${p.power}') (architecture/plugins.md, "Custom fields")`)
  }
  return problems
}
