import { mounted, plugging, type Added, type App, type Column, type Look, type Nav, type Owned, type EmbedPlug, type Preset, type SettingsPage, type Shift } from '@cella/org-ui'
import { logged, logging, presets } from '@cella/org-ui/models'
import { views as log } from '@cella/org-log/app'
import { views as person, settings as personSettings } from '@cella/org-person/app'
import { views as circle } from '@cella/org-circle/app'
import { app as circlePolicy } from '@cella/org-graft-circle-policy/app'
import { app as circlePerson } from '@cella/org-graft-circle-person/app'
import { feats, plugins } from './feats/index.ts'

// The client sides the shell mounts, matching the server's slices by
// name: core's, its feats and the log mounted from their views by core's
// specs, its graft's extensions as they are; then every slice above core
// (`feats/`).
export const apps: App[] = [mounted('person', person, undefined, personSettings), mounted('circle', circle), circlePolicy, circlePerson, mounted('log', log), ...feats]

// The plugs every plugin offers, keyed by the socket each fills, refused
// as the shell loads where one fills a socket its host does not declare.
export const plugs = plugging(plugins)

export const collection = (name: string): Owned | undefined => apps.find((a) => a.collections?.[name])?.collections?.[name]

// The name of the slice that owns a collection.
export const owner = (name: string): string | undefined => apps.find((a) => a.collections?.[name])?.name

// Whether a slice is built read-only: it joins a feat the coop retired, a
// feat by its name, a graft by each feat its name joins, a part by its
// slice's.
export const readOnly = (slice: string | undefined, retired: string[]): boolean =>
  !!slice && slice.split('/')[0].split('-').some((f) => retired.includes(f))

// What each slice adds to a collection, by the slice's name.
export const extensions = (name: string): { slice: string; extension: Added }[] =>
  apps.flatMap((a) => (a.extends?.[name] ? [{ slice: a.name, extension: a.extends[name] }] : []))

// A collection's columns: its owner's, then each extension's over the
// fields it adds to the rows, then the four the core read adds to every
// row from the log, but those of a key it has.
export const columns = (name: string): Column[] =>
  logging([...(collection(name)?.view.columns ?? []), ...extensions(name).flatMap((e) => e.extension.columns ?? [])])

// Which slice provides each of a collection's fields, by key: the empty
// text for the owner's own, which needs no extension at all. A read that
// needs only a few fields of many, a count or a filter's offers, reads
// this to ask of the server only the extensions its fields name, never
// one named by none of them. A key outside this map names none of them
// it knows: an extension's list may read a field its columns never
// declare (`columns` is what a view shows, not every field a select
// reads), so a caller that cannot place a key here must never read it as
// the owner's; `extending` is every extension for it to fail closed to
// instead.
export const providing = (name: string): Record<string, string> => ({
  ...Object.fromEntries((collection(name)?.view.columns ?? []).map((c) => [c.key, ''])),
  ...Object.fromEntries(extensions(name).flatMap((e) => (e.extension.columns ?? []).map((c) => [c.key, e.slice]))),
})

// Every extension's slice name for a collection, in no particular order:
// what a caller that cannot place a field falls back to needing, all of
// them, rather than none.
export const extending = (name: string): string[] => extensions(name).map((e) => e.slice)

// How a collection looks before a view changes it: its owner's look, each
// extension's overriding it, its table hiding the logged fields it adds
// until a view shows them, and every column each of them hides.
export const look = (name: string): Look => {
  const looks = [collection(name)?.view.look ?? {}, ...extensions(name).map((e) => e.extension.look ?? {})]
  const hide = [...columns(name).filter((c) => logged.includes(c)).map((c) => c.key), ...looks.flatMap((l) => l.hide ?? [])]
  return { ...Object.assign({}, ...looks), hide: [...new Set(hide)] }
}

// The board moves a collection's slices make writes, but those of a
// slice built read-only, joining a feat in `retired`.
export const shifts = (name: string, retired: string[] = []): Shift[] => [
  ...(readOnly(owner(name), retired) ? [] : (collection(name)?.view.shifts ?? [])),
  ...extensions(name).flatMap((e) => (readOnly(e.slice, retired) ? [] : (e.extension.shifts ?? []))),
]

// The views a collection offers as tabs: its declared presets and All.
export const views = (name: string): Preset[] =>
  presets([...(collection(name)?.view.views ?? []), ...extensions(name).flatMap((e) => e.extension.views ?? [])])

const order = ['home', 'feature', 'platform']

// The sidebar's navigation: what waits on the acting member; every
// feature's collections, each naming the feat that owns it, of which the
// sidebar shows those its circle shows, the menu items it does not hide,
// enabling apart; and Settings' pages, each first in its group, before
// its collections. `counts` are
// the counted collections' rows for the acting member, by address, in the
// lensed circle where there is a lens; `waiting`, all of them whatever
// the lens.
export const nav = (counts: Record<string, number> = {}, waiting: Record<string, number> = counts): Nav =>
  order
    .map((group) => ({
      group,
      items: [
        ...(group === 'platform'
          ? apps.flatMap((a) => Object.entries(a.settings ?? {}).map(([name, s]) => ({ href: `/settings/${name}`, title: s.title, icon: s.icon, subgroup: s.subgroup, listed: s.listed })))
          : []),
        ...apps.flatMap((a) =>
          Object.entries(a.collections ?? {})
            .filter(([, c]) => (c.view.group ?? 'feature') === group)
            .map(([name, c]) => ({
              href: `/${name}`,
              title: c.view.title,
              icon: c.view.icon,
              count: counts[`/${name}`],
              waiting: waiting[`/${name}`],
              subgroup: c.view.subgroup,
              listed: c.view.listed,
              feature: a.name,
            })),
        ),
      ],
    }))
    .filter((g) => g.items.length)

// The collections the sidebar counts for the acting member.
export const counted = (): string[] =>
  apps.flatMap((a) => Object.entries(a.collections ?? {}).flatMap(([name, c]) => (c.view.counted ? [name] : [])))

// A settings page, by the name in its address.
export const settings = (name: string): SettingsPage | undefined => apps.find((a) => a.settings?.[name])?.settings?.[name]

// Every feat's plug into core's embed socket, by its collection's name:
// each its own page's `embed`, which no extension offers.
export const embedPlugs = (): Record<string, EmbedPlug> =>
  Object.fromEntries(apps.flatMap((a) => Object.entries(a.collections ?? {}).flatMap(([name, o]) => (o.page?.embed ? [[name, o.page.embed]] : []))))
