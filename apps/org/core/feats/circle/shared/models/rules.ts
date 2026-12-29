import { rule } from '@cella/org-models'

// Circle's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by the
// notary; its pg driver lists them and compiles each rule to the `WHEN`
// its guard refuses under, and its conformance test holds the two equal,
// and refusing and allowing alike. A guard judges a write as it leaves
// the circle, so a rule reads that and the payload. What a motion's
// proposal judges too, by a flaw function the guard calls (`row_flaw`,
// `item_flaw`, `enable_flaw`, `install_flaw`, `retire_flaw`), reads the
// circle and the coop's layout or catalogue, several records: those rules
// are SQL's
// alone, at their place, so the proposal and the write are judged by one
// SQL.

// What `circle.showed` judges: the payload's `shown` and `was`, each with
// its JSON type, and whether the circle shows the group, as the write
// leaves it; and what its words name, the circle and the group the
// payload names and what `circle.row_flaw` finds wrong with them.
export interface Showing {
  circle: string | null
  group: string | null
  flaw: string | null
  shownType: string | null
  wasType: string | null
  shown: boolean | null
  was: boolean | null
  held: boolean
}

// What `circle.hid` judges: the payload's `hidden` and `was`, each with
// its JSON type, and whether the circle hides the menu item, as the write
// leaves it; and what its words name, the circle and the menu item the
// payload names and what `circle.item_flaw` finds wrong with them.
export interface Hiding {
  circle: string | null
  item: string | null
  flaw: string | null
  hiddenType: string | null
  wasType: string | null
  hidden: boolean | null
  was: boolean | null
  held: boolean
}

// What `circle.enabled_as` judges: the payload's `enabled` and `was`,
// each with its JSON type, and whether the circle enables the feature, as
// the write leaves it; and what its words name, the circle and the
// feature the payload names and what `circle.enable_flaw` finds wrong
// with them.
export interface Enabling {
  circle: string | null
  feature: string | null
  flaw: string | null
  enabledType: string | null
  wasType: string | null
  enabled: boolean | null
  was: boolean | null
  held: boolean
}

// What `circle.viewed` judges: the circle the payload names, null where
// there is none, and the JSON types of its `spec` and `published`; and
// what its words name, the circle as the payload names it.
export interface Viewing {
  circle: string | null
  named: string | null
  specType: string | null
  publishedType: string | null
}

// What `circle.installs` judges: the JSON types of the payload's `feats`
// and `was`; and what its words name, the names the payload carries and
// what `circle.install_flaw` finds wrong with them.
export interface Installing {
  names: string | null
  flaw: string | null
  featsType: string | null
  wasType: string | null
}

// What `circle.retires` judges: the JSON types of the payload's `feats`,
// `grafts` and `was`; and what its words name, the names the payload
// carries and what `circle.retire_flaw` finds wrong with them.
export interface Retiring {
  names: string | null
  flaw: string | null
  featsType: string | null
  graftsType: string | null
  wasType: string | null
}

const show = ['circle:group:show', 'circle:circle:show']
const hide = ['circle:item:hide', 'circle:circle:hide-item']
const enable = ['circle:feature:enable', 'circle:circle:enable']
const save = 'circle:view:save'
const install = 'circle:circle:install'
const retire = 'circle:circle:retire'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Showing>({
    on: show,
    when: (s) => s.shownType.eq('boolean'),
    refuse: { reason: 'a group is shown or not', fix: 'Say which, shown true or false.' },
  }),
  rule<Showing>({
    on: show,
    when: (s) => s.wasType.eq('boolean'),
    refuse: { reason: 'a group\'s write says whether it was shown before', fix: 'Say which, was true or false.' },
  }),
  rule({
    on: show,
    sqlOnly: 'several records: the circle, no root, and a group of the coop\'s layout, by circle.row_flaw, which a motion\'s proposal judges too',
    refuse: { reason: 'the circle {circle} or the group {group} is none there is to show ({flaw})', fix: 'Show a group of the coop\'s layout in a circle there is, no root.' },
  }),
  rule<Showing>({
    on: show,
    when: (s) => s.was.ne(s.shown).or(s.shown.ne(true)),
    refuse: { reason: 'the circle {circle} shows the group {group} so already', fix: 'Show or hide another group.' },
  }),
  rule<Showing>({
    on: show,
    when: (s) => s.was.ne(s.shown).or(s.shown.ne(false)),
    refuse: { reason: 'the circle {circle} does not show the group {group} so already', fix: 'Show or hide another group.' },
  }),
  rule<Showing>({
    on: show,
    when: (s) => s.held.eq(s.shown),
    refuse: { reason: 'the circle {circle} does not show the group {group} as its entry says', fix: 'Show it as the entry says.' },
  }),
  rule<Hiding>({
    on: hide,
    when: (s) => s.hiddenType.eq('boolean'),
    refuse: { reason: 'a menu item is hidden or not', fix: 'Say which, hidden true or false.' },
  }),
  rule<Hiding>({
    on: hide,
    when: (s) => s.wasType.eq('boolean'),
    refuse: { reason: 'a menu item\'s write says whether it was hidden before', fix: 'Say which, was true or false.' },
  }),
  rule({
    on: hide,
    sqlOnly: 'several records: the circle, no root, and a menu item of the coop\'s layout, by circle.item_flaw, which a motion\'s proposal judges too',
    refuse: { reason: 'the circle {circle} or the menu item {item} is none there is to hide ({flaw})', fix: 'Hide a menu item of the coop\'s layout in a circle there is, no root.' },
  }),
  rule<Hiding>({
    on: hide,
    when: (s) => s.was.ne(s.hidden).or(s.hidden.ne(true)),
    refuse: { reason: 'the circle {circle} hides the menu item {item} so already', fix: 'Hide or show another menu item.' },
  }),
  rule<Hiding>({
    on: hide,
    when: (s) => s.was.ne(s.hidden).or(s.hidden.ne(false)),
    refuse: { reason: 'the circle {circle} does not hide the menu item {item} so already', fix: 'Hide or show another menu item.' },
  }),
  rule<Hiding>({
    on: hide,
    when: (s) => s.held.eq(s.hidden),
    refuse: { reason: 'the circle {circle} does not hide the menu item {item} as its entry says', fix: 'Hide it as the entry says.' },
  }),
  rule<Enabling>({
    on: enable,
    when: (s) => s.enabledType.eq('boolean'),
    refuse: { reason: 'a feature is enabled or not', fix: 'Say which, enabled true or false.' },
  }),
  rule<Enabling>({
    on: enable,
    when: (s) => s.wasType.eq('boolean'),
    refuse: { reason: 'a feature\'s write says whether it was enabled before', fix: 'Say which, was true or false.' },
  }),
  rule({
    on: enable,
    sqlOnly: 'several records: the circle, and a feature the coop installed that a circle enables, by circle.enable_flaw, which a motion\'s proposal judges too',
    refuse: { reason: 'the circle {circle} or the feature {feature} is none there is to enable ({flaw})', fix: 'Enable a feature the coop installed in a circle there is.' },
  }),
  rule<Enabling>({
    on: enable,
    when: (s) => s.was.ne(s.enabled).or(s.enabled.ne(true)),
    refuse: { reason: 'the circle {circle} enables the feature {feature} so already', fix: 'Enable or disable another feature.' },
  }),
  rule<Enabling>({
    on: enable,
    when: (s) => s.was.ne(s.enabled).or(s.enabled.ne(false)),
    refuse: { reason: 'the circle {circle} does not enable the feature {feature} so already', fix: 'Enable or disable another feature.' },
  }),
  rule<Enabling>({
    on: enable,
    when: (s) => s.held.eq(s.enabled),
    refuse: { reason: 'the circle {circle} does not enable the feature {feature} as its entry says', fix: 'Enable it as the entry says.' },
  }),
  rule<Viewing>({
    on: save,
    when: (s) => s.circle.exists(),
    refuse: { reason: 'no circle {named}', fix: 'Save a view to a circle there is.' },
  }),
  rule({
    on: save,
    sqlOnly: 'a pattern, a collection\'s name as its address writes it, which the builder has no term for',
    refuse: { reason: 'a view is of a collection', fix: 'Name one, as its address does.' },
  }),
  rule({
    on: save,
    sqlOnly: 'a pattern, a name not blank, which the builder has no term for, in one WHEN with its length',
    refuse: { reason: 'a view has a name of at most 80 characters', fix: 'Give it one.' },
  }),
  rule<Viewing>({
    on: save,
    when: (s) => s.specType.eq('object'),
    refuse: { reason: 'a view holds its spec, what its address says', fix: 'Save the view as it is open.' },
  }),
  rule<Viewing>({
    on: save,
    when: (s) => s.publishedType.eq('boolean'),
    refuse: { reason: 'a view is published to the coop or not', fix: 'Say which, published true or false.' },
  }),
  rule<Installing>({
    on: install,
    when: (s) => s.featsType.eq('array').and(s.wasType.eq('array')),
    refuse: { reason: 'an install says the feats it installs and those installed before it', fix: 'Give feats and was, each a list.' },
  }),
  rule({
    on: install,
    sqlOnly: 'several records: the names against the coop\'s catalogue and the feats installed before, by circle.install_flaw, which a motion\'s proposal judges too',
    refuse: { reason: 'the names {names} are no sound install ({flaw})', fix: 'Install feats the catalogue holds and the coop has not.' },
  }),
  rule({
    on: install,
    sqlOnly: 'several records: the feats the names name, from the coop\'s catalogue',
    refuse: { reason: 'the install\'s feats are not those its names, {names}, name', fix: 'Install what the names name, but what was installed.' },
  }),
  rule({
    on: install,
    sqlOnly: 'several records: the feats the coop has installed',
    refuse: { reason: 'the coop does not have installed what the install of {names} says was installed', fix: 'Install from what the coop has installed.' },
  }),
  rule<Retiring>({
    on: retire,
    when: (s) => s.featsType.eq('array').and(s.graftsType.eq('array')).and(s.wasType.eq('array')),
    refuse: {
      reason: 'a retire says the feats it retires, the grafts that retire with them and those installed before it',
      fix: 'Give feats, grafts and was, each a list.',
    },
  }),
  rule({
    on: retire,
    sqlOnly: 'several records: the names against the coop\'s catalogue, the feats installed before and those requiring them, by circle.retire_flaw, which a motion\'s proposal judges too',
    refuse: { reason: 'the names {names} are no sound retire ({flaw})', fix: 'Retire feats the coop installed that no installed feat requires.' },
  }),
  rule({
    on: retire,
    sqlOnly: 'several records: the feats the names name, from the coop\'s catalogue',
    refuse: { reason: 'the retire\'s feats are not those its names, {names}, name', fix: 'Retire what the names name of what was installed.' },
  }),
  rule({
    on: retire,
    sqlOnly: 'several records: the grafts the notary\'s registries name joining the feats, by circle.joints',
    refuse: { reason: 'the retire\'s grafts are not those joining the feats its names, {names}, name', fix: 'Retire the grafts joining its feats with them.' },
  }),
  rule({
    on: retire,
    sqlOnly: 'several records: the feats the coop has installed and not retired',
    refuse: { reason: 'the coop does not have installed what the retire of {names} says was installed', fix: 'Retire from what the coop has installed.' },
  }),
]
