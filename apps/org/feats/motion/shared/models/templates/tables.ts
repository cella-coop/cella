// The generator's tables: what each parameter of a template picks, as
// data. Kinds, feats and default keys are named by their strings, as a
// fixture's actions name them, never by an import. A release that
// changes a table changes the generator's version (`index.ts`).

// The forms the generator has tables for: each one's country, as the
// catalogue's `countries` write it, and the kinds its law admits.
export const forms: Readonly<Record<string, { country: string; kinds: readonly string[] }>> = {
  'cta-es': { country: 'ES', kinds: ['worker'] },
  'scop-sarl-fr': { country: 'FR', kinds: ['worker'] },
}

export const sizes = ['small', 'medium'] as const
export const books = ['later', 'now'] as const

// The root circle, as each form's founding makes it and its defaults
// name it.
export const root = 'ag'

// The circle a medium coop coordinates by beside the root, made by the
// template's motion, deciding by consent as every circle is made, and
// the mandate by which it arranges its own features: the one policy a
// template carries that takes no default, since it names a circle only a
// medium coop has, and a default every other coop would show as left.
export const coordination = {
  id: 'coordination',
  name: 'Coordination',
  purpose: 'Coordinates the working circles between assemblies',
  arranges: 'The {circle: coordination} circle holds {power: arrange-features}, to arrange the features of its {scope: own} circle, by motion',
}

// What the root circle decides by, where a size asks other than the
// consent every circle is made with.
export const decides: Readonly<Record<string, string>> = { medium: 'majority' }

// The defaults a parameter takes, and no other template does: open books
// and its disclosure rule, for a kind whose members see the coop's books.
export const gated: Readonly<Record<string, { kind?: readonly string[] }>> = {
  'open-books': { kind: ['worker'] },
  disclosure: { kind: ['worker'] },
}

// The feats every template installs beside the builtins: governance,
// office and operations, none keeping jurisdiction data, so they install
// in every country; and what a kind and the books add.
export const installs = ['meeting', 'document', 'report', 'project', 'task'] as const
export const kinds: Readonly<Record<string, readonly string[]>> = { worker: ['timesheet'] }
export const kept = ['account', 'transaction', 'bill', 'returns', 'invoice', 'contact'] as const
export const keptBy: Readonly<Record<string, readonly string[]>> = { worker: ['employment', 'payslip', 'expense'] }
