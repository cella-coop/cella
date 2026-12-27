// Change flags (architecture/flags.md, "Flags"): a feat declares each in its
// `feat.toml`, `flags = ["split"]`, a lowercase word or words joined by
// hyphens; only the feat itself reads one, by `flagged(db, '<feat>',
// '<name>')`, `useFlag('<feat>', '<name>')` or `cella.flagged('<feat>',
// '<name>')` in its code or its SQL, outside its `_tests/`; and a flag
// nothing reads is refused, so the commit that makes its change whole
// removes the flag with the branch it chose between.

import { basename } from 'node:path'
import { under } from '../repo.mjs'

const flagRead = /\b(?:flagged|useFlag)\(\s*(?:[A-Za-z_$][\w$.]*\s*,\s*)?['"]([^'"]*)['"]\s*,\s*['"]([^'"]*)['"]\s*\)/g

export default function flags(t) {
  const { repo, text, apps, descendants, listed } = t
  const errors = []
  const fail = (msg) => errors.push(msg)
  const flagFiles = (dir) => under(repo, dir, ['_tests']).filter((f) => /\.(ts|mts|js|mjs|svelte|sql)$/.test(f))
  for (const app of apps) {
    const feats = new Map(descendants(app).map((d) => [basename(d), d]))
    const read = new Map([...feats.keys()].map((f) => [f, new Set()]))
    for (const file of flagFiles(app)) {
      text(file).split('\n').forEach((line, i) => {
        for (const [, feat, name] of line.matchAll(flagRead)) {
          const own = [...feats.values()].find((d) => file.startsWith(`${d}/`) && !descendants(d).some((c) => file.startsWith(`${c}/`)))
          if (!own || basename(own) !== feat) {
            fail(`${file}:${i + 1}: reads the change flag ${name} of ${feat}; only the feat declaring a flag reads it, never another slice, so read it in ${feats.get(feat) ?? `the feat ${feat}`} (architecture/flags.md, "Flags")`)
          } else if (!listed(own, 'flags').includes(name)) {
            fail(`${file}:${i + 1}: reads the change flag ${name}, which ${own}/feat.toml does not declare; declare it there, flags = ["${name}"] (architecture/flags.md, "Flags")`)
          } else {
            read.get(feat).add(name)
          }
        }
      })
    }
    for (const [feat, d] of feats) {
      for (const name of listed(d, 'flags')) {
        if (!/^[a-z]+(-[a-z]+)*$/.test(name)) {
          fail(`${d}/feat.toml: declares the change flag "${name}"; a flag is a lowercase word, or words joined by hyphens (architecture/flags.md, "Flags")`)
        } else if (!read.get(feat).has(name)) {
          fail(`${d}/feat.toml: declares the change flag ${name}, which nothing of ${feat} reads; once its change is whole, remove the flag with the branch it chose between (architecture/flags.md, "Flags")`)
        }
      }
    }
  }
  return errors
}
