CREATE SCHEMA field;

CREATE SEQUENCE field.number;
CREATE SEQUENCE field.filled;

-- Core's field types, and no others: what a field socket names and a
-- field is of.
CREATE FUNCTION field.types() RETURNS text[]
LANGUAGE sql IMMUTABLE
RETURN ARRAY['text', 'number', 'money', 'date', 'ref'];

-- Whether a value, as JSON, is one of its type's, null clearing any: a
-- text not blank of at most 2000 characters, a number, a sum in minor
-- units, whole, with its currency's code, a day, or a Ref.
CREATE FUNCTION field.fits(type text, value jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE
RETURN value IS NULL OR jsonb_typeof(value) = 'null' OR CASE type
  WHEN 'text' THEN jsonb_typeof(value) = 'string' AND value #>> '{}' ~ '\S' AND length(value #>> '{}') <= 2000
  WHEN 'number' THEN jsonb_typeof(value) = 'number'
  WHEN 'money' THEN jsonb_typeof(value) = 'object' AND jsonb_typeof(value -> 'amount') = 'number'
    AND (value ->> 'amount') ~ '^-?[0-9]{1,15}$' AND coalesce(value ->> 'currency', '') ~ '^[A-Z]{3}$'
    AND (SELECT count(*) FROM jsonb_object_keys(value)) = 2
  WHEN 'date' THEN jsonb_typeof(value) = 'string' AND value #>> '{}' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    AND pg_input_is_valid(value #>> '{}', 'date')
  WHEN 'ref' THEN jsonb_typeof(value) = 'string' AND value #>> '{}' ~ '^[a-z][a-z0-9-]*/.+$'
  ELSE false
END;

-- A custom field, defined by people on the records of one kind, as a Ref
-- names them (`tasks`), in one circle, of one of core's types; who
-- defined it and on what day. `circle` is text: field migrates before
-- the circles and, a core feat, names none of them. A field never
-- changes once defined.
CREATE TABLE field.field (
  id text PRIMARY KEY CHECK (id ~ '^fd-[0-9]{4,}$'),
  circle text NOT NULL CHECK (circle ~ '\S'),
  kind text NOT NULL CHECK (kind ~ '^[a-z][a-z0-9-]{0,39}$'),
  name text NOT NULL CHECK (name ~ '\S' AND length(name) <= 80),
  type text NOT NULL CHECK (type = ANY (field.types())),
  definer text NOT NULL,
  defined date NOT NULL
);

CREATE INDEX ON field.field (kind, circle);

-- Each fill of a field on a record, by the record's Ref, in its circle:
-- the newest, by its number, is the value the record holds, and one of
-- null clears it. A fill is never changed: the next one replaces it.
-- Field's own command fills one, through the field socket.
CREATE TABLE field.value (
  id text PRIMARY KEY CHECK (id ~ '^fv-[0-9]{4,}$'),
  field text NOT NULL REFERENCES field.field,
  record text NOT NULL CHECK (record ~ '^[a-z][a-z0-9-]*/.+$'),
  circle text NOT NULL,
  value jsonb
);

CREATE INDEX ON field.value (record, field);

-- The kinds of record that take custom fields, each with the types it
-- accepts, some of core's, and the feat keeping it, plugged by
-- `field.lets_fields`: a field is defined only on a kind here, of a type
-- it accepts.
CREATE TABLE field.socket (
  kind text PRIMARY KEY CHECK (kind ~ '^[a-z][a-z0-9-]{0,39}$'),
  types text[] NOT NULL CHECK (cardinality(types) > 0 AND types <@ field.types()),
  owner text NOT NULL
);

-- Every reader reads it, under the policy `registry` it takes as it is
-- made (`circle.scoped`): which kinds take which fields is no one's data.
COMMENT ON TABLE field.socket IS 'registry: the kinds of record that take custom fields, each with the types it accepts, plugged by the feat keeping it';

-- The app reads no field and no value but through `field.fields`,
-- `field.defined` and `field.valued`, each served only where its reader
-- reads the record they are on: their rows are under
-- row-level security, which lets the app insert and read none, and the
-- guards role read them all.
ALTER TABLE field.field ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE field.value ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY held ON field.field TO cella_app USING (false) WITH CHECK (true);
CREATE POLICY held ON field.value TO cella_app USING (false) WITH CHECK (true);
CREATE POLICY guards ON field.field FOR SELECT TO cella_guards USING (true);
CREATE POLICY guards ON field.value FOR SELECT TO cella_guards USING (true);

GRANT USAGE ON SCHEMA field TO cella_app, cella_guards;
GRANT INSERT ON field.field, field.value TO cella_app;
GRANT USAGE ON SEQUENCE field.number, field.filled TO cella_app;
GRANT SELECT ON field.field, field.value TO cella_guards;
GRANT SELECT ON field.socket TO cella_app, cella_guards;

-- Its WHENs are field's rules, shared/models/rules.ts, compiled by its
-- driver, the patterns written by hand at their place, and its THENs
-- their words; _tests/conformance.test.ts holds them equal.

-- field:field:define — whoever holds arrange-features over the circle the
-- payload names defines a field on a kind of its records: a kind as a
-- Ref names it, which a field socket plugs, a name, a type of core's its
-- kind's socket accepts, and the field the write made.
CREATE FUNCTION field.defines(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN nullif(payload ->> 'circle', '') IS NULL
      THEN 'a field is defined in a circle. Name the circle whose records show it.'
    WHEN coalesce(payload ->> 'kind', '') !~ '^[a-z][a-z0-9-]{0,39}$'
      THEN 'a field is on a kind of records. Name it as a Ref does, tasks.'
    WHEN s.kind IS NULL
      THEN coalesce(p.kind::text, 'none') || ' take no custom fields. Define one on a kind whose feat plugs the field socket.'
    WHEN coalesce(payload ->> 'name', '') !~ '\S' OR length(payload ->> 'name') > 80
      THEN 'a field has a name of at most 80 characters. Give it one.'
    WHEN payload ->> 'type' NOT IN ('text', 'number', 'money', 'date', 'ref')
      THEN 'a field is of one of core''s types. Choose text, number, money, date or ref.'
    WHEN NOT (payload ->> 'type' = ANY (s.types))
      THEN coalesce(s.kind::text, 'none') || ' take fields of ' || coalesce(array_to_string(s.types, ', ')::text, 'none') || ' alone. Choose one of them.'
    WHEN f.id IS NULL
      THEN 'the write made no field. Define it with this write.'
  END
  FROM (SELECT payload ->> 'field' AS id, payload ->> 'kind' AS kind) p
  LEFT JOIN field.socket s ON s.kind = p.kind
  LEFT JOIN field.field f ON f.id = p.id;
END;

INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('field:field:define', 'arrange-features', NULL, 'field');
INSERT INTO cella.guard (op, fn, owner) VALUES
  ('field:field:define', 'field.defines(jsonb)', 'field');

-- Whether the reader reads a feat's records in a circle, by the test
-- those records' own row-level policy takes (architecture/graft-placement.md, "Reading"):
-- by a mandate for `read` whose scope covers the circle, or by a power
-- the feat names as reading its records there (`cella.reading`,
-- `cella.circles`), each asked of `cella.reader()`. It never asks the
-- current user, which in field's reads, running as their owner, is the
-- owner, nor `cella.writing()`, true inside every signed write, so no
-- caller reads past it by asking inside one. No one reads a record in no
-- circle.
CREATE FUNCTION field.reads(feat text, circle text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp
RETURN reads.circle IS NOT NULL AND (
  reads.circle = ANY (cella.covered('read'))
  OR reads.circle = ANY (cella.circles(reads.feat)));

REVOKE EXECUTE ON FUNCTION field.reads(text, text) FROM PUBLIC;

-- The circle a record is in now, as the holder its kind's plug names
-- finds it (`cella.host`), where the reader reads its feat's records
-- there (`field.reads`); null for a record no feat holds and for one the
-- reader does not read. Field's reads serve a record's fields and values
-- only in the circle it gives, never in one their caller names.
CREATE FUNCTION field.read_in(ref text) RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT h.circle
  FROM (SELECT cella.host('field:value:fill', read_in.ref) ->> 'circle' AS circle) h
  JOIN cella.plug p ON p.socket = 'fields' AND p.kind = split_part(read_in.ref, '/', 1)
  WHERE field.reads(p.owner, h.circle);
END;

REVOKE EXECUTE ON FUNCTION field.read_in(text) FROM PUBLIC;

-- The fields defined on a record's kind in its circle, in the order they
-- were defined, each with its value on that record, the newest fill's,
-- or null. Read past every policy, it finds the record's circle itself
-- and serves its fields only where the reader reads the record there
-- (`field.read_in`): a record they do not read has none.
CREATE FUNCTION field.fields(record text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'type', f.type,
                                               'value', CASE WHEN jsonb_typeof(v.value) = 'null' THEN NULL ELSE v.value END)
                            ORDER BY length(f.id), f.id), '[]'::jsonb)
  FROM (SELECT field.read_in(fields.record) AS circle) r
  JOIN field.field f ON f.kind = split_part(fields.record, '/', 1) AND f.circle = r.circle
  LEFT JOIN LATERAL (
    SELECT x.value FROM field.value x
    WHERE x.field = f.id AND x.record = fields.record
    ORDER BY length(x.id) DESC, x.id DESC
    LIMIT 1
  ) v ON true;
END;

COMMENT ON FUNCTION field.fields(text) IS 'audience: shared by ref: a record''s custom fields and their values, served only where its reader reads the record';
REVOKE EXECUTE ON FUNCTION field.fields(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION field.fields(text) TO cella_app;

-- The fields defined on a kind, in the order they were defined, each
-- with its circle: a collection's custom fields, each offered only in a
-- circle where the reader reads the kind's records (`field.reads`).
CREATE FUNCTION field.defined(kind text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'type', f.type, 'circle', f.circle)
                            ORDER BY length(f.id), f.id), '[]'::jsonb)
  FROM field.field f
  JOIN cella.plug p ON p.socket = 'fields' AND p.kind = f.kind
  WHERE f.kind = defined.kind AND field.reads(p.owner, f.circle);
END;

COMMENT ON FUNCTION field.defined(text) IS 'audience: shared by ref: the custom fields of a kind, each only in a circle where its reader reads the kind''s records';
REVOKE EXECUTE ON FUNCTION field.defined(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION field.defined(text) TO cella_app;

-- The values of the records some Refs name, by record and then by field,
-- the newest fill's, a record holding none left out: the values of a
-- collection's rows. Each record's are served only in the circle it is
-- in now and only where the reader reads it there (`field.read_in`), so
-- a Ref of a record they do not read is left out, whoever names it.
CREATE FUNCTION field.valued(records text[]) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT coalesce(jsonb_object_agg(r.record, r.vs), '{}'::jsonb)
  FROM (
    SELECT x.record, jsonb_object_agg(f.id, v.value) AS vs
    FROM unnest(valued.records) AS x(record)
    CROSS JOIN LATERAL (SELECT field.read_in(x.record) AS circle) h
    JOIN field.field f ON f.kind = split_part(x.record, '/', 1) AND f.circle = h.circle
    JOIN LATERAL (
      SELECT y.value FROM field.value y
      WHERE y.field = f.id AND y.record = x.record
      ORDER BY length(y.id) DESC, y.id DESC
      LIMIT 1
    ) v ON jsonb_typeof(v.value) <> 'null'
    GROUP BY x.record
  ) r;
END;

COMMENT ON FUNCTION field.valued(text[]) IS 'audience: shared by ref: the custom fields'' values of a collection''s rows, each only where its reader reads the record';
REVOKE EXECUTE ON FUNCTION field.valued(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION field.valued(text[]) TO cella_app;

-- field:field:define: the field its entry names, defined by its actor on
-- its day.
CREATE FUNCTION field.fold_define(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO field.field (id, circle, kind, name, type, definer, defined)
  SELECT p ->> 'field', p ->> 'circle', p ->> 'kind', p ->> 'name', p ->> 'type',
         fold_define.entry ->> 'actor', (fold_define.entry ->> 'date')::date
  FROM (SELECT fold_define.entry -> 'payload' AS p) x;
END;

SELECT cella.lets_fold('field:field:define', 1, 'field.fold_define(jsonb)', 'field');

-- A fill as `filling` makes it, under the id its entry names: its fold,
-- `field.fold_fill`, calls it.
CREATE FUNCTION field.fold_filling(payload jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO field.value (id, field, record, circle, value)
  VALUES (fold_filling.payload ->> 'filled', fold_filling.payload ->> 'field', fold_filling.payload ->> 'record',
          fold_filling.payload ->> 'circle', CASE WHEN jsonb_typeof(fold_filling.payload -> 'value') = 'null' THEN NULL ELSE fold_filling.payload -> 'value' END);
END;
