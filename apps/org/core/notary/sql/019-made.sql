-- The notary at 0.13.0: the log's index of the records its entries are
-- about (`cella.about`). A database made before it is upgraded in place;
-- the read of each record's first and latest entries is org core's,
-- beside `cella.records`.
ALTER EXTENSION cella UPDATE;

-- The ids of the rows an entry carries as the state before the log, as
-- the founding carries it under `carried`: each row's id, a plain text or
-- a number, as text, none for a row with no id or an entry carrying no
-- state. A function of the form alone, so the log keeps an index of them
-- beside `log_about`, which finds the founding as the origin entry of a
-- record it carried in without reading its form, whose rows a founding
-- holds by the thousand. Its cost is set high, as reading a founding's
-- whole state is, so the planner finds an entry through the index and
-- never by reading every form, as it would on a log of a few entries.
CREATE FUNCTION cella.carries(form jsonb) RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE COST 1000000
RETURN ARRAY(
  SELECT r ->> 'id'
  FROM jsonb_array_elements(CASE WHEN jsonb_typeof(form -> 'carried' -> 'tables') = 'array' THEN form -> 'carried' -> 'tables' ELSE '[]' END) t
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(t -> 'rows') = 'array' THEN t -> 'rows' ELSE '[]' END) r
  WHERE jsonb_typeof(r -> 'id') IN ('string', 'number')
);
CREATE INDEX log_carries ON cella.log USING gin (cella.carries(form));

-- An imported entry's author, from the provenance its payload carries:
-- the one it claims as known, or, where it knows none, the one it
-- infers, the claim for every field (`*`) read before those of the
-- fields it names, in their names' order. `how` says which, or `unknown`
-- where it claims neither, its author then null; an author is its text,
-- or null where it is kept as a personal value's commitment, which no
-- read of the log opens. An entry carrying the state before the log, as
-- the founding does under `carried`, is an import claiming no author and
-- no date, so its `how` is `unknown`. No row for an entry that is no
-- import's, whose `import` the notary did not name and which carries no
-- state.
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
    WHERE jsonb_typeof(form -> 'import') = 'object' AND jsonb_typeof(f.claim -> 'author') = 'object' AND f.claim -> 'author' ? k.how
    ORDER BY k.rank, f.field <> '*', f.field
    LIMIT 1
  ) c ON true
  WHERE jsonb_typeof(form -> 'import') = 'object' OR jsonb_typeof(form -> 'carried') = 'object';
END;

-- Each id's first and latest settled entries about it, their dates and
-- actors: when the record was created and last updated, and by whom, as
-- the core read gives every collection's rows them. Where its first entry
-- is imported, it was created by its original author wherever the import
-- knows or infers one (`cella.authorship`), `authored` saying which, and
-- by the importer, the entry's actor, only where it claims none,
-- `authored` saying `unknown`; `imported_by` and `imported` are then the
-- importer and the day the log took it, beside the author and never in
-- its place. All three are null where a write made it. A record the
-- founding carried in, as a founding carries the state a scope held
-- before its log, has the founding as its first entry, found by
-- `cella.carries`, before every other entry about it whatever their
-- dates, since the state it carries stood before the log: an import
-- claiming no author and no date, so the record was created on the
-- founding's day by the founding's actor, who brought it in, its
-- author unknown. So every record has an origin entry, and
-- none is matched by its table: an id is a record's whatever its kind. A
-- forgone effect changed nothing and counts for neither; an id no entry
-- names has no row. Each id asked, once however often it is asked, is
-- looked up in the log's two indexes by itself, so the cost grows with
-- the ids and the entries about them, never with the log; its first and
-- latest, the earliest and the latest of the settled entries the indexes
-- find by each one's date, an imported entry's its effective date
-- (`cella.effective`), and by its number where two share a day, are then
-- read by their numbers, so an imported record's history is dated and
-- ordered by its own days while the log keeps the order it was appended
-- in. A carried row's entry is dated by its log date and its author is
-- known unknown, so its form, the founding's whole state, is never read
-- for it. It tells an entry's date and actor of any id it is asked, so
-- the app alone calls it, for records its reader reads (below).
--
-- The entries about an id sit behind `OFFSET 0` so the planner cannot
-- turn the search for their first and latest into a walk of the log's
-- primary key from either end, filtering every entry by the id until one
-- matches, which for an id few entries name reads nearly the whole log.
CREATE FUNCTION cella.made(ids text[])
RETURNS TABLE (id text, created date, created_by text, updated date, updated_by text, authored text, imported_by text, imported date)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
  SELECT i.id, a.made,
         CASE WHEN o.how IN ('known', 'inferred') THEN o.author ELSE f.actor END,
         a.changed, u.actor,
         o.how, CASE WHEN o.how IS NOT NULL THEN f.actor END, CASE WHEN o.how IS NOT NULL THEN f.date END
  FROM (SELECT DISTINCT x FROM unnest(ids) AS asked(x) WHERE x IS NOT NULL) i(id)
  CROSS JOIN LATERAL (
    SELECT (array_agg(e.n ORDER BY e.day, e.n, e.carried DESC))[1] AS first,
           (array_agg(e.dated ORDER BY e.day, e.n, e.carried DESC))[1] AS made,
           (array_agg(e.carried ORDER BY e.day, e.n, e.carried DESC))[1] AS carried,
           (array_agg(e.n ORDER BY e.day DESC, e.n DESC, e.carried))[1] AS last,
           (array_agg(e.dated ORDER BY e.day DESC, e.n DESC, e.carried))[1] AS changed
    FROM ((SELECT l.n, d.day, d.day AS dated, false AS carried FROM cella.log l
           CROSS JOIN LATERAL (SELECT cella.effective(l.date, l.form) AS day) d
           WHERE cella.about(l.op, l.form) @> ARRAY[i.id] AND l.settled
           OFFSET 0)
          UNION ALL
          (SELECT l.n, '-infinity'::date, l.date, true FROM cella.log l
           WHERE cella.carries(l.form) @> ARRAY[i.id] AND l.settled
           OFFSET 0)) e
  ) a
  JOIN cella.log f ON f.n = a.first JOIN cella.log u ON u.n = a.last
  LEFT JOIN LATERAL (
    SELECT 'unknown'::text AS how, NULL::text AS author WHERE a.carried
    UNION ALL
    SELECT x.how, x.author FROM cella.authorship(f.form) x WHERE NOT a.carried
  ) o ON true
$$;

-- It answers every id it is asked, so it would tell its caller that an
-- entry names an id they cannot read: the app's alone, which asks it only
-- of records its reader reads.
REVOKE EXECUTE ON FUNCTION cella.made(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.made(text[]) TO cella_app;
