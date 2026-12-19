// The graft's writes and reactions, its reads, and its slice, which the
// shell mounts.
import { command, plural, type FormFields, type Slice } from '@cella/org-db'
import { arrangeFeature, enableFeature, hideItem, showGroup } from '@cella/org-circle/api'
import { circles, forms as motionForms } from '@cella/org-motion/api'
import { apply, carried, close, propose, put } from './writes.ts'
import { roll, turnout } from '../drivers/pg/roll.ts'
import { changes } from '../drivers/pg/changes.ts'
import { amending, appointing, featuring, organization, ruling, standing } from '../drivers/pg/asking.ts'
import { stances } from '../drivers/pg/asks.ts'
import * as forms from './forms.ts'

export { apply, carried, close, foundScope, propose, put } from './writes.ts'
export type { Applied } from '../handlers/apply.ts'
export type { Admitted } from '../handlers/carried.ts'
export type { Founded, Founding } from '../../shared/models/founding.ts'
export { roll, turnout } from '../drivers/pg/roll.ts'
export { changes } from '../drivers/pg/changes.ts'
export type { Shown } from '../../shared/models/changes.ts'
export { amending, appointing, featuring, organization, ruling, standing } from '../drivers/pg/asking.ts'
export { stances } from '../drivers/pg/asks.ts'

// What each switch on a circle's features page reads: the features laid
// out, a group shown, a menu item hidden or a feature enabled, each
// `yes` or `no`; and a close none, its record the motion.
const arranged = { features: { kind: 'text', required: true } } as const satisfies FormFields
const shown = { group: { kind: 'text', required: true }, shown: { kind: 'text', values: ['yes', 'no'] } } as const satisfies FormFields
const hidden = { item: { kind: 'text', required: true }, hidden: { kind: 'text', values: ['yes', 'no'] } } as const satisfies FormFields
const enabled = { feature: { kind: 'text', required: true }, enabled: { kind: 'text', values: ['yes', 'no'] } } as const satisfies FormFields
const recorded = {} as const satisfies FormFields

// A motion's roll and outcome on its page and its turnout in the list;
// its proposal, replaced by one that fixes its roll in the same verdict,
// and its close by one that counts its roll; and, in the close's
// transaction, what it decides, carried out, its admissions among them.
// On a member's page, proposing their
// admission, suspension or exclusion, and on an employee's own, applying
// to join; on a circle's, a seat in it, what the motion feat proposes
// about its powers, or, from its Settings tab, its amendment; on a
// mandate's, its change or its revocation; and from Settings'
// Organization page, the coop's particulars replaced, and from a
// circle's features page, its features.
export const slice: Slice = {
  name: 'membership-motion/circles',
  extends: {
    motions: {
      list: turnout,
      // Its roll and outcome, and what its actions change, each as its diff
      // shows it.
      item: async (db, motion, actor) => {
        const r = await roll(db, motion, actor)
        return r && { ...r, changes: await changes(db, motion) }
      },
      actions: {
        propose: command('motion:motion:propose', (form, _, deps) => motionForms.propose(form, deps.db), propose, motionForms.proposed),
        close: command('motion:motion:close', (_, id) => ({ motion: id ?? '' }), close, recorded),
      },
    },
    people: {
      item: (db, member, actor) => standing(db, member, actor),
      actions: {
        propose: command('motion:motion:propose', (form, id) => forms.standing(form, id ?? ''), put, forms.standingFields),
        apply: command('membership:member:apply', (form, id) => forms.applying(form, id ?? ''), apply, forms.applyingFields),
      },
    },
    // The stances waiting on the acting member, in their inbox.
    inbox: { rows: stances },
    circles: {
      item: async (db, circle) => {
        const seats = await appointing(db, circle)
        const terms = await amending(db, circle)
        return seats && terms ? { ...seats, amending: terms } : null
      },
      actions: {
        propose: command('motion:motion:propose', (form, _, deps) => motionForms.propose(form, deps.db), propose, motionForms.proposed),
        appoint: command('motion:motion:propose', (form, id, deps) => forms.appointing(form, id ?? '', deps.db), put, forms.appointingFields),
        put: command('motion:motion:propose', (form, id, deps) => circles.about(form, id ?? '', deps.db), async (input, deps) => propose(await circles.putting(input, deps.db), deps), circles.concerning),
      },
    },
    mandates: {
      actions: {
        put: command('motion:motion:propose', (form, id, deps) => circles.revised(form, id ?? '', deps.db), async (input, deps) => propose(await circles.putting(input, deps.db), deps), circles.concerning),
      },
    },
  },
  // Settings' Organization page: the coop's particulars, which only the
  // assembly's motion replaces, and the scope's address and timezone; and
  // each circle's features page, a page of the circle, the root's laying
  // out the coop's features and another's choosing the groups it shows
  // and the menu items it hides, and every circle's choosing the features it
  // enables, its own setting apart from what it shows, which a holder of
  // `arrange-features` over
  // it changes at once, and anyone else proposes to the circle whose
  // motion changes them; and on each,
  // the changes to propose gathered across them, proposed as one motion
  // (`basket`).
  settings: {
    organization: {
      read: (db) => organization(db),
      actions: {
        propose: command('motion:motion:propose', (form, _, deps) => forms.particulars(form, deps.db), propose, forms.particularsFields),
        basket: command('motion:motion:propose', (form, _, deps) => forms.basket(form, deps.db), propose, forms.basketFields),
      },
    },
    features: {
      read: async (db, _, circle) => (circle ? featuring(db, circle) : null),
      actions: {
        arrange: plural('circle:feature:arrange', (form, circle) => ({ circle: circle ?? '', features: form.get('features') }), arrangeFeature, arranged),
        show: plural('circle:group:show', (form, circle) => ({ circle: circle ?? '', group: form.get('group'), shown: form.get('shown') === 'yes' }), showGroup, shown),
        hide: plural('circle:item:hide', (form, circle) => ({ circle: circle ?? '', item: form.get('item'), hidden: form.get('hidden') === 'yes' }), hideItem, hidden),
        enable: plural('circle:feature:enable', (form, circle) => ({ circle: circle ?? '', feature: form.get('feature'), enabled: form.get('enabled') === 'yes' }), enableFeature, enabled),
        propose: command('motion:motion:propose', (form, _, deps) => motionForms.propose(form, deps.db), propose, motionForms.proposed),
        basket: command('motion:motion:propose', (form, _, deps) => forms.basket(form, deps.db), propose, forms.basketFields),
      },
    },
    rules: {
      read: async (db, _, circle) => (circle ? ruling(db, circle) : null),
      actions: {
        propose: command('motion:motion:propose', (form, circle, deps) => forms.settings(form, circle ?? '', deps.db), propose, forms.settingsFields),
        basket: command('motion:motion:propose', (form, _, deps) => forms.basket(form, deps.db), propose, forms.basketFields),
      },
    },
  },
  on: {
    'motion:motion:close': async (request, deps) => carried((request as { motion: string }).motion, deps),
  },
}
