+++
title = "How others do it"
updated = 2026-12-28
+++

# How others do it

The inspirations, and where cella differs. Each names a product only
for the idea cella took or left; none is the model. How other business
software joins two apps:

| | installs as | joins two apps by | extends another by | depends on | who writes |
|---|---|---|---|---|---|
| Odoo | addon, `depends` | a link module, `auto_install` once its dependencies are | in place: `_inherit` and `super()` | any module | the ORM: any module, any model |
| Tryton | module, `depends` | `Pool.register(…, depends=…)` | in place, through `PoolMeta` | any module | the ORM |
| ERPNext | app, `required_apps` | Link fields and `doc_events` | custom fields and events | any module | the document API |
| Business Central | extension, `app.json` | table and page extensions, and events | additive, and events; the base is closed | any module | AL records |
| cella | feat | grafts with their own data, built in once their feats are installed | only its own data | nothing: requirements only | commands, through the notary |

Inspired by Odoo's link modules: a graft joins two feats as a link
module joins two apps, and a category groups feats as an app category
does. Its practice bears out three choices: link modules work at
scale; people belong in core, since it keeps every person and company
in one table; and invoicing ships with the books. Beyond business
software:

| | |
|---|---|
| A modular monolith | Modules seal their internals and talk through events or APIs, inspired by Spring Modulith; a module there can still depend on another's API, and a feat cannot. |
| Database per service | Each service owns its data, and work across services runs as a chain of steps or events; cella's feats do so in one process, not over a network. |
| Extension points | Inspired by Eclipse: a plugin declares an extension point and others contribute extensions, cella's sockets and plugs. |
| Escalation | A mutual dependency moves up into a component that depends on both (Lakos, *Large-Scale C++ Software Design*, 1996): a graft. Its sibling, demotion, pushes shared code down into a common base: core. |

Where cella differs:

- Feats are sealed. Upgrades hurt where modules extend in place:
  OpenUpgrade exists to migrate customized Odoo databases, and Business
  Central moved to extensions that only add and subscribe.
- Feats never import each other, only require each other at install.
  No system we know works this way: this is the bet.
- Membership is a feat, not core: who a member is is core's person,
  and the authority an org gives is core's circles, their roles and
  tenures; a membership names a core person as a feat's row names a
  circle ([people are core](feats.md#people-are-core)).

Sources: Odoo's [module manifest](https://www.odoo.com/documentation/18.0/developer/reference/backend/module.html),
Tryton's [pool](https://docs.tryton.org/7.6/server/ref/pool.html),
Frappe's [hooks](https://docs.frappe.io/framework/user/en/python-api/hooks),
Business Central's [AL extensions](https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/developer/devenv-dev-overview),
[Spring Modulith](https://spring.io/projects/spring-modulith),
[database per service](https://microservices.io/patterns/data/database-per-service.html)
and [OpenUpgrade](https://github.com/OCA/OpenUpgrade).
