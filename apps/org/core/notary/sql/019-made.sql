-- The notary at 0.13.0: the log's index of the records its entries are
-- about (`cella.about`). A database made before it is upgraded in place;
-- the read of each record's first and latest entries is org core's,
-- beside `cella.records`.
ALTER EXTENSION cella UPDATE;

-- The rows the log's first entry carried whose id is among `ids`: each
-- its table's schema and name and its id as text, as `cella.about` gives
-- ids. None where the first entry carried no state.
CREATE FUNCTION cella.carried_rows(ids text[])
RETURNS TABLE (schema text, tab text, id text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT DISTINCT split_part(t ->> 'table', '.', 1), split_part(t ->> 'table', '.', 2), r ->> 'id'
  FROM cella.log l
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(l.form -> 'carried' -> 'tables') = 'array' THEN l.form -> 'carried' -> 'tables' ELSE '[]' END) t
  CROSS JOIN LATERAL jsonb_array_elements(t -> 'rows') r
  JOIN (SELECT DISTINCT i FROM unnest(carried_rows.ids) i) i ON i.i = r ->> 'id'
  WHERE l.n = (SELECT min(m.n) FROM cella.log m);
END;
REVOKE EXECUTE ON FUNCTION cella.carried_rows(text[]) FROM PUBLIC;

-- An imported entry's author, from the provenance its payload carries:
-- the one it claims as known, or, where it knows none, the one it
-- infers, the claim for every field (`*`) read before those of the
-- fields it names, in their names' order. `how` says which, or `unknown`
-- where it claims neither, its author then null; an author is its text,
-- or null where it is kept as a personal value's commitment, which no
-- read of the log opens. No row for an entry that is no import's, whose
-- `import` the notary did not name.
CREATE FUNCTION cella.authorship(form jsonb)
RETURNS TABLE (how text, author text)
LANGUAGE sql IMMUTABLE
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT coalesce(c.how, 'unknown'), c.author
  FROM (SELECT 1) one
  LEFT JOIN LATERAL (
    SELECT k.how, CASE WHEN jsonb_typeof(f.claim -> 'author' -> k.how) = 'string' THEN f.claim -> 'author' ->> k.how END AS author
    FROM jsonb_each(CASE WHEN jsonb_typeof(form -> 'provenance' -> 'fields') = 'object' THEN form -> 'provenance' -> 'fields' ELSE '{}' END) f(field, claim)
    CROSS JOIN (VALUES ('known', 0), ('inferred', 1)) k(how, rank)
    WHERE jsonb_typeof(f.claim -> 'author') = 'object' AND f.claim -> 'author' ? k.how
    ORDER BY k.rank, f.field <> '*', f.field
    LIMIT 1
  ) c ON true
  WHERE jsonb_typeof(form -> 'import') = 'object';
END;

-- Each id's first and latest settled entries about it, their dates and
-- actors: when the record was created and last updated, and by whom, as
-- the core read gives every collection's rows them. Where its first entry
-- is imported, it was created by its original author wherever the import
-- knows or infers one (`cella.authorship`), `authored` saying which, and
-- by the importer, the entry's actor, only where it claims none,
-- `authored` saying `unknown`; `imported_by` and `imported` are then the
-- importer and the day the log took it, beside the author and never in
-- its place. All three are null where a write made it. A forgone effect
-- changed nothing and counts for neither; an id no entry names has no
-- row. Each id asked, once however often it is asked, is looked up in the
-- log's index by itself, so the cost grows with the ids and the entries
-- about them, never with the log; its first and latest, the earliest and
-- the latest of the settled entries the index finds by each one's date,
-- an imported entry's its effective date (`cella.effective`), and by its
-- number where two share a day, are then read by their numbers, so an
-- imported record's history is dated and ordered by its own days while
-- the log keeps the order it was appended in. It tells an entry's date
-- and actor of any id it is asked, so the app alone calls it, for records
-- its reader reads (below).
--
-- The entries about an id sit behind `OFFSET 0` so the planner cannot
-- turn the search for their first and latest into a walk of the log's
-- primary key from either end, filtering every entry by the id until one
-- matches, which for an id few entries name reads nearly the whole log.
--
-- A record the log's first entry carried, as a founding carries the
-- state a scope held before its log, was made before the log, so no
-- entry created it: the first entry naming it is a later write, whose
-- actor did not make it, and the founding's actor did not either. Its
-- created and created_by are null. A carried row is matched to the
-- record by its id and by its table, whose schema or name is the key the
-- first entry names the id under, so a record made since, sharing its id
-- with a carried row of another kind, as a number may, keeps its own.
CREATE FUNCTION cella.made(ids text[])
RETURNS TABLE (id text, created date, created_by text, updated date, updated_by text, authored text, imported_by text, imported date)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
  WITH c AS (SELECT * FROM cella.carried_rows(ids))
  SELECT i.id, CASE WHEN w.carried THEN NULL ELSE cella.effective(f.date, f.form) END,
         CASE WHEN w.carried THEN NULL WHEN o.how IN ('known', 'inferred') THEN o.author ELSE f.actor END,
         cella.effective(u.date, u.form), u.actor,
         o.how, CASE WHEN o.how IS NOT NULL THEN f.actor END, CASE WHEN o.how IS NOT NULL THEN f.date END
  FROM (SELECT DISTINCT x FROM unnest(ids) AS asked(x) WHERE x IS NOT NULL) i(id)
  CROSS JOIN LATERAL (
    SELECT (array_agg(e.n ORDER BY e.day, e.n))[1] AS first, (array_agg(e.n ORDER BY e.day DESC, e.n DESC))[1] AS last
    FROM (SELECT l.n, cella.effective(l.date, l.form) AS day FROM cella.log l
          WHERE cella.about(l.op, l.form) @> ARRAY[i.id] AND l.settled
          OFFSET 0) e
  ) a
  JOIN cella.log f ON f.n = a.first JOIN cella.log u ON u.n = a.last
  LEFT JOIN LATERAL cella.authorship(f.form) o ON true
  CROSS JOIN LATERAL (
    SELECT EXISTS (
      SELECT FROM c CROSS JOIN LATERAL unnest(array_prepend(split_part(f.op, ':', 2), string_to_array(split_part(f.op, ':', 1), '-'))) k
      WHERE c.id = i.id AND f.form ->> k = i.id AND k IN (c.schema, c.tab)
    ) AS carried
  ) w
$$;

-- It answers every id it is asked, so it would tell its caller that an
-- entry names an id they cannot read: the app's alone, which asks it only
-- of records its reader reads.
REVOKE EXECUTE ON FUNCTION cella.made(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.made(text[]) TO cella_app;
