+++
title = "On disk"
updated = 2026-12-28
+++

# On disk

```
apps/org/                      one coop's app
  app.toml                     its manifest: the app, its rung, the coop, the feats
                               it installs, their grafts and its jurisdiction
  core/                        always installed, used by every feat
    feats/                     its own feats
      circle/                1
      membership/            1
      person/                1
      policy/                1
      blob/                  3  bytes once, attachments on every record
      field/                 3  the field store and engine: custom fields on every record
    grafts/                    its own grafts
      circle-person/         1  tenures
      circle-policy/         1
    libs/                    2  shared code: analytics, body, commands, crypto, db,
                                guards, keystore, log, models, pdf, plugins, sign,
                                sockets, ui, vat; gobl, the standard the invoice
                                codec maps to
    notary/                  2  the cella Postgres extension: checks and signs every write
    shells/                  2  every transport, built per coop: analytics, cli,
                                docs, graphql, mcp, rest, web
    import/                  2  the import engine: parse, map, preview, dedupe, undo
    jurisdictions/           2  the jurisdiction record, currencies, rounding modes
    editor/                  3  the block editor, and its embed socket
    index/                   3  the reference index: every stored Ref, and its backlinks
    views/                   3  the view specs: card, collection, page, dashboard
    registry/                2  the registry and the plugin barrels, generated per build
    operations/              2  the pipeline: plan, check, build, rehearse, switch, verify
  feats/                       the feats, by category
    expense/                   claims for money spent, opened
      feat.toml                its category and requirements
      index.md                 its doc
      shared/models/           the domain, public, imported by client and server
        expense.ts             state, commands, decide, evolve
        events.ts              domain events, some public
        rules.ts               rules, as data
        sockets/receipts.ts    what expense accepts
        jurisdictions/fr.ts    France's data and rules, shaken out where fr isn't enabled
        codecs/                pure mappings to and from standards
      server/                  what runs on the coop's server
        api/                   calls, plural, which every shell serves:
                               commands/submit.ts, queries/mine.ts, importers/expenses.ts
        handlers/expense.ts    one per command: load, decide, evolve, append
        ports/index.ts         what a handler needs, as types
        drivers/               every adapter to the outside
          pg/                  all of its SQL: schema.sql (tables, row-level security,
                               compiled rules), views.sql, queries.ts
          peppol/send.ts       a network, for example: delivery through an access point
      client/                  what runs in the browser
        api/plugs/index.ts     what expense offers: a Claims tab on a person's page
        api/views/             mounted by core's specs: card, collection, dashboard, page
        components/            its own blocks, from the UI kit
        hooks/                 screen state, shared through context
  grafts/                      the heavy joints
    expense-project/           an expense filed under a project
      shared/models/rebill.ts  its command and rules
      server/api/commands/rebill.ts
      server/drivers/pg/schema.sql   the rebill junction, both sides by id
      client/api/plugs/index.ts      the project on an expense's page
  plugins/                     the light joints, owner-host; none built yet
    task-event/                task into the event
      index.ts                 binds quickCreate into agendaActions, and on agreed calls create
      @cella/plugin/task-event/client   generated: task's plugs, the event's sockets
      @cella/plugin/task-event/server   generated: task's api, the event's domain events
```

A number is the test that admits a part of core: **1**, every feat
needs it; **2**, it is infrastructure, not a domain; **3**, it is a
generic socket every record gets. Anything failing all three stays a
feat.

Every path above is today's: each move to it landed as its own
stream.
