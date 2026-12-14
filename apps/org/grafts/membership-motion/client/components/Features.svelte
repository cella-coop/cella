<script lang="ts">
  import { arrangement, itemised, Section, Settings, useShell, type Declared } from '@cella/org-ui'
  import type { Featuring } from '../../shared/models/asking.ts'

  // A circle's features page in Settings. The root's arranges the coop's
  // layout: the tree of the menu items it lists, in its order, each under
  // a group, a feature waiting in the default group drawn as its feat's
  // items, and the rest of the menu items of the features the coop
  // installed, left out, each placed by dragging, apart from its feat's
  // others. Any other circle's lists the layout's groups in its order,
  // each with a switch showing it in the circle, and under each its menu
  // items, each with a switch showing it, off where the circle hides it:
  // the circle drops what it does not show, never moves or renames it.
  // That is its menu alone. Every circle's page, the root's among them,
  // lists after it each feature a circle enables or not, with a switch
  // enabling it in the circle, its own setting apart from its menu: a
  // feature's write in a circle that has not enabled it is refused. A
  // reader holding `arrange-features` over the circle saves each drop and
  // each turn at once; for anyone else it joins the changes to propose to
  // the circle that holds the power over it, the circle itself where it
  // does: the layout as an `arrange-features` action, a group's switch as
  // a `show-group`, a menu item's as a `hide-item`, a feature's as an
  // `enable-feature`.
  let { data }: { data: Featuring } = $props()
  const shell = useShell()

  // A menu item, `feature.collection`, by its collection's name; a
  // feature by its own.
  const named = (entry: string) => {
    const name = entry.split('.').at(-1) ?? entry
    return name.charAt(0).toUpperCase() + name.slice(1)
  }
  const feats = (listing: string) => arrangement.listed(listing).map((p) => p.value)
  // The root's layout spelt as menu items (`itemised`), and its choices:
  // those it lists, then each menu item of a feature installed it does not
  // list.
  const features = $derived(itemised(data.features, shell.menu))
  const choices = $derived.by(() => {
    const listed = feats(features)
    const installed = feats(itemised(data.installed.join(', '), shell.menu)).filter((m) => !listed.includes(m))
    return [...listed, ...installed].map((f) => ({ value: f, label: named(f) }))
  })
  const and = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? ''))
  const toggle = [
    { value: 'yes', label: 'Shown' },
    { value: 'no', label: 'Hidden' },
  ]
  const enabling = [
    { value: 'yes', label: 'Enabled' },
    { value: 'no', label: 'Disabled' },
  ]
  const write = (name: string) => (data.may ? { write: name } : { refused: data.refused })

  // What the layout's motion title says: what it adds to the menu and
  // drops from it, or that it rearranges the menu where it does neither.
  function says(value: string, was: string): string {
    const now = feats(value)
    const before = feats(was)
    const on = now.filter((f) => !before.includes(f)).map(named)
    const off = before.filter((f) => !now.includes(f)).map(named)
    const parts = [on.length ? `add ${and(on)}` : '', off.length ? `drop ${and(off)}` : ''].filter(Boolean)
    const said = parts.join(' and ')
    return said ? `${said.charAt(0).toUpperCase()}${said.slice(1)} in the coop's menu` : `Rearrange the coop's features`
  }

  const layout: Declared[] = $derived([
    {
      name: 'features',
      label: 'Features',
      value: features,
      choices,
      grouped: true,
      ...write('arrange'),
      motion: { kind: 'arrange-features', args: (value) => ({ circle: data.circle, features: value }), labels: { features: 'New features' }, says },
    },
  ])

  const rows: Declared[] = $derived(
    data.groups.flatMap((g, i): Declared[] => {
      const shown = data.shown.includes(g.id)
      return [
        {
          name: `group:${g.id}`,
          label: g.name,
          type: 'toggle',
          value: shown ? 'yes' : 'no',
          options: toggle,
          ...(i === 0
            ? { help: `The coop's menu items sit in its groups, in the coop's order. ${data.name} shows the groups switched on, and of each the menu items switched on; what it does not show is left out of its sidebar, never moved, and changes nothing it may write: a feature's records are written in ${data.name} only where it enables the feature, below.` }
            : {}),
          ...write('show'),
          post: (v) => ({ group: g.id, shown: v }),
          motion: {
            kind: 'show-group',
            args: (v) => ({ circle: data.circle, group: g.id, shown: v }),
            says: (v) => `${v === 'yes' ? 'Show' : 'Hide'} ${g.name} in ${data.name}`,
          },
        },
        ...g.features.map(
          (f): Declared => ({
            name: `item:${f}`,
            label: named(f),
            type: 'toggle',
            depth: 1,
            disabled: !shown,
            value: data.hidden.includes(f) ? 'no' : 'yes',
            options: toggle,
            ...write('hide'),
            post: (v) => ({ item: f, hidden: v === 'yes' ? 'no' : 'yes' }),
            motion: {
              kind: 'hide-item',
              args: (v) => ({ circle: data.circle, item: f, hidden: v === 'yes' ? 'no' : 'yes' }),
              says: (v) => `${v === 'yes' ? 'Show' : 'Hide'} ${named(f)} in ${data.name}`,
            },
          }),
        ),
      ]
    }),
  )

  const enables: Declared[] = $derived(
    data.judged.map(
      (f, i): Declared => ({
        name: `enabled:${f}`,
        label: `${named(f)} enabled`,
        type: 'toggle',
        value: data.enabled.includes(f) ? 'yes' : 'no',
        options: enabling,
        ...(i === 0 && data.root
          ? { help: `A feature's records are written in ${data.name} only where it enables the feature, whatever its menu shows; disabling one keeps its records, read as before.` }
          : {}),
        ...write('enable'),
        post: (v) => ({ feature: f, enabled: v }),
        motion: {
          kind: 'enable-feature',
          args: (v) => ({ circle: data.circle, feature: f, enabled: v }),
          says: (v) => `${v === 'yes' ? 'Enable' : 'Disable'} ${named(f)} in ${data.name}`,
        },
      }),
    ),
  )
</script>

<Section title={data.name}>
  <Settings settings={[...(data.root ? layout : rows), ...enables]} decider={data.decider} where={data.name} />
</Section>
