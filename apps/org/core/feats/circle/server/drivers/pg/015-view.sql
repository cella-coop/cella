-- A circle's own views of a collection: what a viewer's own view holds,
-- its address's parameters as one spec, saved to the circle by whoever
-- holds `arrange-features` over it by a seat (`circle:view:save`), the
-- same power its features and its icon are arranged under
-- (`012-features.sql`, `013-icon.sql`). Every member in the circle sees
-- it as a tab of the collection beside All; one the circle publishes is
-- the coop's to find too, among the assembly's published views. A view is
-- a read's shape and never its rows: whoever opens it reads through the
-- collection's own query, bounded by row-level security and the
-- disclosure policies as any read is, so a published view shows each
-- reader only what they may read, and nothing of how much it leaves out.
-- A save adds a view of its own id, never changing another, so two saves
-- commute.
CREATE TABLE circle.view (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9]{6,24}$'),
  circle text NOT NULL REFERENCES circle.circle,
  collection text NOT NULL CHECK (collection ~ '^[a-z][a-z0-9-]{0,39}$'),
  name text NOT NULL CHECK (name ~ '\S' AND length(name) <= 80),
  spec jsonb NOT NULL CHECK (jsonb_typeof(spec) = 'object'),
  published boolean NOT NULL DEFAULT false
);
CREATE INDEX ON circle.view (collection, circle);

-- Its WHENs are circle's rules, shared/models/rules.ts, compiled by its
-- driver, a pattern written by hand at its place;
-- _tests/conformance.test.ts holds them equal, and each THEN its rule's
-- words.

-- What is wrong with a view a save names: a circle there is, a
-- collection, a name and a spec.
CREATE FUNCTION circle.viewed(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN c.id IS NULL
      THEN 'no circle ' || coalesce(p.circle::text, 'none') || '. Save a view to a circle there is.'
    WHEN coalesce(payload ->> 'collection', '') !~ '^[a-z][a-z0-9-]{0,39}$'
      THEN 'a view is of a collection. Name one, as its address does.'
    WHEN coalesce(payload ->> 'name', '') !~ '\S' OR length(payload ->> 'name') > 80
      THEN 'a view has a name of at most 80 characters. Give it one.'
    WHEN jsonb_typeof(payload -> 'spec') IS DISTINCT FROM 'object'
      THEN 'a view holds its spec, what its address says. Save the view as it is open.'
    WHEN jsonb_typeof(payload -> 'published') IS DISTINCT FROM 'boolean'
      THEN 'a view is published to the coop or not. Say which, published true or false.'
  END
  FROM (SELECT payload ->> 'circle' AS circle) p
  LEFT JOIN circle.circle c ON c.id = p.circle;
END;

INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('circle:view:save', 'arrange-features', NULL, 'circle');
INSERT INTO cella.guard (op, fn, owner) VALUES
  ('circle:view:save', 'circle.viewed(jsonb)', 'circle');

GRANT SELECT ON circle.view TO cella_app, cella_guards;
GRANT INSERT ON circle.view TO cella_app;

-- An unpublished view is its circle's: read by those who sit in the
-- circle and those whose mandates for `arrange-features` cover it; a
-- published one by every member of the scope too, as the assembly's
-- published views list them, and by no reader outside it.
ALTER TABLE circle.view ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY structure ON circle.view TO cella_app
  USING ((SELECT circle.whole()) OR circle = ANY ((SELECT circle.own())::text[])
    OR circle = ANY ((SELECT cella.covered('arrange-features'))::text[])
    OR (published AND (SELECT circle.inside()))) WITH CHECK (true);
CREATE POLICY structure_guards ON circle.view FOR SELECT TO cella_guards USING (true);

-- circle:view:save: the view its entry names, as it names it.
CREATE FUNCTION circle.fold_view(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO circle.view (id, circle, collection, name, spec, published)
  SELECT p ->> 'view', p ->> 'circle', p ->> 'collection', p ->> 'name', p -> 'spec', (p ->> 'published')::boolean
  FROM (SELECT fold_view.entry -> 'payload' AS p) x;
END;

SELECT cella.lets_fold('circle:view:save', 1, 'circle.fold_view(jsonb)', 'circle');

-- The version of each domain event these commands make, which the notary
-- stamps on each of their entries (architecture/record-changes.md, "Domain events over
-- time").
SELECT cella.lets_version('circle:view:save', 'viewed', 1);
