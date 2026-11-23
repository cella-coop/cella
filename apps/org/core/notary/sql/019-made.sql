-- The notary at 0.13.0: the log's index of the records its entries are
-- about (`cella.about`). A database made before it is upgraded in place;
-- the read of each record's first and latest entries is org core's,
-- beside `cella.records`.
ALTER EXTENSION cella UPDATE;

-- Each id's first and latest settled entries about it, their dates and
-- actors: when the record was created and last updated, and by whom, as
-- the core read gives every collection's rows them. A forgone effect
-- changed nothing and counts for neither; an id no entry names has no
-- row. Each id asked, once however often it is asked, is looked up in the
-- log's index by itself, so the cost grows with the ids and the entries
-- about them, never with the log; its first and latest, the lowest and
-- highest numbered settled entries the index finds, are then read by
-- their numbers. What it gives, an entry's date and actor and the ids
-- `cella.records` names, is every reader's already.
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
RETURNS TABLE (id text, created date, created_by text, updated date, updated_by text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF coalesce(cardinality(ids), 0) = 0 THEN
    RETURN;
  ELSIF cardinality(ids) <= 1000 THEN
    RETURN QUERY
      WITH a AS (
        SELECT x.id, min(l.n) AS first, max(l.n) AS last
        FROM cella.log l CROSS JOIN LATERAL unnest(cella.about(l.op, l.form)) x(id)
        WHERE cella.about(l.op, l.form) && made.ids AND l.settled AND x.id = ANY (made.ids)
        GROUP BY x.id
      ), c AS (
        SELECT * FROM cella.carried_rows(made.ids)
      )
      SELECT a.id, CASE WHEN w.carried THEN NULL ELSE f.date END, CASE WHEN w.carried THEN NULL ELSE f.actor END, u.date, u.actor
      FROM a JOIN cella.log f ON f.n = a.first JOIN cella.log u ON u.n = a.last
      CROSS JOIN LATERAL (
        SELECT EXISTS (
          SELECT FROM c CROSS JOIN LATERAL unnest(array_prepend(split_part(f.op, ':', 2), string_to_array(split_part(f.op, ':', 1), '-'))) k
          WHERE c.id = a.id AND f.form ->> k = a.id AND k IN (c.schema, c.tab)
        ) AS carried
      ) w;
  ELSE
    RETURN QUERY
      WITH a AS (
        SELECT x.id, min(l.n) AS first, max(l.n) AS last
        FROM cella.log l CROSS JOIN LATERAL unnest(cella.about(l.op, l.form)) x(id)
        JOIN (SELECT DISTINCT i FROM unnest(made.ids) i) i ON i.i = x.id
        WHERE l.settled
        GROUP BY x.id
      ), c AS (
        SELECT * FROM cella.carried_rows(made.ids)
      )
      SELECT a.id, CASE WHEN w.carried THEN NULL ELSE f.date END, CASE WHEN w.carried THEN NULL ELSE f.actor END, u.date, u.actor
      FROM a JOIN cella.log f ON f.n = a.first JOIN cella.log u ON u.n = a.last
      CROSS JOIN LATERAL (
        SELECT EXISTS (
          SELECT FROM c CROSS JOIN LATERAL unnest(array_prepend(split_part(f.op, ':', 2), string_to_array(split_part(f.op, ':', 1), '-'))) k
          WHERE c.id = a.id AND f.form ->> k = a.id AND k IN (c.schema, c.tab)
        ) AS carried
      ) w;
  END IF;
END
$$;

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
