-- The project feat's published queries (architecture/package.md, "Queries in
-- SQL"): each project and each milestone as its reader reads it, under
-- the tables' own row-level policies, which a graft joining the project
-- feat reads it through, never its tables; a guard, run as cella_guards,
-- reads the whole through them (architecture/grafts.md, "Permission
-- propagation").
CREATE VIEW project.portfolio WITH (security_invoker = true) AS
SELECT p.id, p.circle, p.title, p.started, p.due, p.currency, p.budget, p.archived
FROM project.project p;

COMMENT ON VIEW project.portfolio IS 'query: each project, its circle, its days, its budget and its currency, and the day it was archived';

CREATE VIEW project.phases WITH (security_invoker = true) AS
SELECT m.circle, m.project, m.n, m.title, m.due, m.completed
FROM project.milestone m;

COMMENT ON VIEW project.phases IS 'query: each milestone of a project, by its number, its due day and the day it was completed';

GRANT SELECT ON project.portfolio, project.phases TO cella_app, cella_guards;

-- A project as `project.portfolio` shows it, its row read FOR UPDATE as
-- its reader, for a write that must count against its budget one after
-- another, as a share of it does, and that a budget set at the same time
-- waits for: Postgres locks a row through a view only for a role that may
-- update the view.
CREATE FUNCTION project.pinned(id text) RETURNS SETOF project.portfolio
LANGUAGE sql VOLATILE
BEGIN ATOMIC
  SELECT p.id, p.circle, p.title, p.started, p.due, p.currency, p.budget, p.archived
  FROM project.project p WHERE p.id = pinned.id FOR UPDATE;
END;

-- What the grafts joining project call, published as its queries
-- (architecture/package.md, "Queries in SQL").
COMMENT ON FUNCTION project.pinned(text) IS 'query: a project as project.portfolio shows it, its row read FOR SHARE';
