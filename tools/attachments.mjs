// attachments: the rule "An attachments socket names one of its own
// feat's powers" (AGENTS.md, "Placement"; architecture/plugins.md, "Attachments").
// A feat's records take attachments through an attachments socket,
// `attachments(kind, power, class)` from core blob's models, in its own
// models: its kind, its power and its class written as words, so that
// what it says is read from its source. Its SQL plugs the same socket by
// `blob.lets_attach(kind, power, class, holder, owner)`, as itself, and
// the power is its own: one no other slice's SQL registers, a socket
// naming another feat's power, or a socket and a plug that disagree,
// being refused.

// Each attachments socket a models file declares, by `file` and its
// `text`, and what is wrong with each: none where it imports no
// `attachments` from core blob.
export function socketed(file, text) {
  if (!/import\s*\{[^}]*\battachments\b[^}]*\}\s*from\s*'@cella\/org-blob\/models'/.test(text)) {
    return { sockets: [], problems: [] }
  }
  const sockets = []
  const problems = []
  for (const call of text.matchAll(/\battachments\s*\(([^)]*)\)/g)) {
    const m = /^\s*'([a-z][a-z0-9-]*)'\s*,\s*'([a-z][a-z-]*)'\s*,\s*'([a-z][a-z-]*)'\s*$/.exec(call[1])
    if (!m) {
      problems.push(`${file}: an attachments socket names its kind, one of its own feat's powers and its class as words, attachments('workers', 'hire-worker', 'payroll'): \`attachments(${call[1].trim()})\` (architecture/plugins.md, "Attachments")`)
      continue
    }
    sockets.push({ file, kind: m[1], power: m[2], class: m[3] })
  }
  return { sockets, problems }
}

// What is wrong with a feat's sockets and its plugs: `feat` its name,
// `sockets` what its models declare, `plugs` every `blob.lets_attach` the
// SQL makes, `powers` every row of cella.power it registers.
export function plugged(feat, sockets, plugs, powers) {
  const problems = []
  const own = plugs.filter((p) => p.owner === feat)
  const say = (s) => `attachments('${s.kind}', '${s.power}', '${s.class}')`
  for (const s of sockets) {
    if (!own.some((p) => p.kind === s.kind && p.power === s.power && p.class === s.class)) {
      problems.push(`${s.file}: ${feat} declares ${say(s)}, which its SQL does not plug: blob.lets_attach('${s.kind}', '${s.power}', '${s.class}', '<${feat}>.holding(text)', '${feat}') (architecture/plugins.md, "Attachments")`)
    }
    const others = [...new Set(powers.filter((p) => p.power === s.power && p.owner !== feat).map((p) => p.owner))]
    if (others.length && !powers.some((p) => p.power === s.power && p.owner === feat)) {
      problems.push(`${s.file}: an attachments socket names one of its own feat's powers: ${s.power} is ${others.join(' and ')}'s, not ${feat}'s (architecture/plugins.md, "Attachments")`)
    }
  }
  for (const p of own.filter((p) => !sockets.some((s) => s.kind === p.kind && s.power === p.power && s.class === p.class))) {
    problems.push(`${p.at ?? feat}: ${feat} plugs the attachments socket for ${p.kind} by ${p.power}, of class ${p.class}, which its models declare as no socket: ${say(p)} (architecture/plugins.md, "Attachments")`)
  }
  return problems
}
