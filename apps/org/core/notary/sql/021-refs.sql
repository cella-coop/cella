-- The reference index (architecture.md, "References"): one row per Ref a
-- record stores, from, to, role and the entry that stored it. A Ref is a
-- record's kind, the collection it is a row of, and its id, written
-- `<kind>/<id>` as the record's address is, `tasks/t-3`. The log alone
-- writes it: an entry whose logged payload carries `refs`, a list of
-- `{ "from": "<kind>/<id>", "role": "<role>", "to": ["<kind>/<id>", …] }`,
-- each the whole set of that record's Refs in that role, or `add` and
-- `drop` in place of `to`, what a write changed of it, restates them as
-- it is appended. It is no state table, so a fold, copying the log
-- into a fresh database, makes it again entry for entry. Org's core keeps
-- it beside the notary, as it keeps the folds, so the extension ships no
-- new version for it.

-- The kinds of record a Ref may name or be stored on, each a collection
-- by the name its address takes and the slice that keeps it.
CREATE TABLE cella.ref_kind (
  kind text PRIMARY KEY CHECK (kind ~ '^[a-z][a-z0-9-]*$'),
  owner text NOT NULL
);
REVOKE ALL ON cella.ref_kind FROM PUBLIC;
GRANT SELECT ON cella.ref_kind TO PUBLIC;

-- The roles a record of a kind stores Refs in, each with the words the
-- record a Ref points at shows the one storing it by, in its Linked from:
-- "embeds it", "is about it".
CREATE TABLE cella.ref_role (
  kind text NOT NULL REFERENCES cella.ref_kind,
  role text NOT NULL CHECK (role ~ '^[a-z][a-z0-9-]*$'),
  label text NOT NULL CHECK (btrim(label) <> ''),
  owner text NOT NULL,
  PRIMARY KEY (kind, role)
);
REVOKE ALL ON cella.ref_role FROM PUBLIC;
GRANT SELECT ON cella.ref_role TO PUBLIC;

-- Declares a kind of record a slice keeps, a superuser's, from its
-- migration; again by the same slice, nothing changes, and by another,
-- it is refused, naming the slice that keeps it.
CREATE FUNCTION cella.lets_refer(kind text, owner text) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  held text;
BEGIN
  INSERT INTO cella.ref_kind (kind, owner) VALUES (lets_refer.kind, lets_refer.owner)
  ON CONFLICT ON CONSTRAINT ref_kind_pkey DO NOTHING;
  SELECT k.owner INTO held FROM cella.ref_kind k WHERE k.kind = lets_refer.kind;
  IF held IS DISTINCT FROM lets_refer.owner THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      '%s declares the kind %s, which %s keeps; a kind is declared once, by the slice keeping it', lets_refer.owner, lets_refer.kind, held);
  END IF;
END
$$;
REVOKE EXECUTE ON FUNCTION cella.lets_refer(text, text) FROM PUBLIC;

-- Declares a role a record of a kind stores Refs in, with its words, a
-- superuser's, from the migration of the slice that stores them, the only
-- slice whose writes may store Refs in it; again by the same slice, its
-- words are restated, and by another, it is refused, naming the slice
-- that declared it.
CREATE FUNCTION cella.lets_ref(kind text, role text, label text, owner text) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  held text;
BEGIN
  INSERT INTO cella.ref_role (kind, role, label, owner) VALUES (lets_ref.kind, lets_ref.role, lets_ref.label, lets_ref.owner)
  ON CONFLICT ON CONSTRAINT ref_role_pkey DO NOTHING;
  SELECT x.owner INTO held FROM cella.ref_role x WHERE x.kind = lets_ref.kind AND x.role = lets_ref.role;
  IF held IS DISTINCT FROM lets_ref.owner THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      '%s declares the role %s of %s, which %s declared; a role is declared once, by the slice storing its Refs', lets_ref.owner, lets_ref.role, lets_ref.kind, held);
  END IF;
  UPDATE cella.ref_role x SET label = lets_ref.label WHERE x.kind = lets_ref.kind AND x.role = lets_ref.role;
END
$$;
REVOKE EXECUTE ON FUNCTION cella.lets_ref(text, text, text, text) FROM PUBLIC;

-- One row per stored Ref: the record storing it, its role, the record it
-- points at, and the entry that first stored it.
CREATE TABLE cella.ref (
  from_kind text NOT NULL,
  from_id text NOT NULL,
  role text NOT NULL,
  to_kind text NOT NULL,
  to_id text NOT NULL,
  entry bigint NOT NULL,
  PRIMARY KEY (from_kind, from_id, role, to_kind, to_id)
);
CREATE INDEX ref_to ON cella.ref (to_kind, to_id);
REVOKE ALL ON cella.ref FROM PUBLIC;

-- A Ref's kind and id, `<kind>/<id>`, refused by entry `n` where it is
-- no text of that shape.
CREATE FUNCTION cella.ref_parts(n bigint, given jsonb, OUT kind text, OUT id text)
LANGUAGE plpgsql IMMUTABLE SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF jsonb_typeof(given) IS DISTINCT FROM 'string' THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      'entry %s stores the Ref %s, which is no text; a Ref is written <kind>/<id>, as tasks/t-3', n, coalesce(given::text, 'null'));
  END IF;
  kind := split_part(given #>> '{}', '/', 1);
  id := substr(given #>> '{}', length(kind) + 2);
  IF kind = '' OR id = '' THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      'entry %s stores the Ref %s, which names no kind or no id; a Ref is written <kind>/<id>, as tasks/t-3', n, given #>> '{}');
  END IF;
END
$$;
REVOKE EXECUTE ON FUNCTION cella.ref_parts(bigint, jsonb) FROM PUBLIC;

-- Restates the Refs entry `n` carries: for each record and role it
-- names, by the whole set, `to`, the rows it no longer lists go and those
-- it adds come in, so an empty `to` drops them all; by a change, `add`
-- and `drop`, those it adds come in and those it drops go, the rest kept,
-- so concurrent confluent writes each adding a Ref keep both. Each row is
-- kept with the entry that first stored it. A Ref from a kind and role no slice declares, or to a kind none
-- keeps, is refused, naming the declaration that would allow it, and the
-- write with it; so is one in a role declared by a slice whose write the
-- entry does not carry: the op's, `op`, or one registering its fold, as a
-- graft extending the op does, or a slice one of them joins, as a graft
-- runs a feat's published write in its own. A slice's writes store only
-- its own Refs (AGENTS.md, "Ownership"). A superuser's: the log's
-- trigger runs it.
CREATE FUNCTION cella.restate_refs(n bigint, op text, refs jsonb) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  r jsonb;
  f record;
  t record;
  held text;
  slice text := split_part(op, ':', 1);
BEGIN
  IF jsonb_typeof(refs) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
      'entry %s carries refs that are no list; refs is a list of { from, role, to }', n);
  END IF;
  FOR r IN SELECT e FROM jsonb_array_elements(refs) e LOOP
    IF jsonb_typeof(r -> 'role') IS DISTINCT FROM 'string'
      OR (CASE WHEN r ? 'to' THEN jsonb_typeof(r -> 'to') IS DISTINCT FROM 'array' OR r ? 'add' OR r ? 'drop'
               ELSE NOT (r ? 'add' OR r ? 'drop')
                 OR (r ? 'add' AND jsonb_typeof(r -> 'add') IS DISTINCT FROM 'array')
                 OR (r ? 'drop' AND jsonb_typeof(r -> 'drop') IS DISTINCT FROM 'array') END) THEN
      RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
        'entry %s carries the refs %s, which name no role, or neither a list to nor lists add and drop; each is { from, role, to } or { from, role, add, drop }', n, r::text);
    END IF;
    SELECT * INTO f FROM cella.ref_parts(n, r -> 'from');
    SELECT x.owner INTO held FROM cella.ref_role x WHERE x.kind = f.kind AND x.role = r ->> 'role';
    IF held IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
        'entry %s stores a Ref from %s in the role %s, which no slice declares for %s; cella.lets_ref(%L, %L, <its words>, <owner>) in the migration of the slice storing it would allow it',
        n, r ->> 'from', r ->> 'role', f.kind, f.kind, r ->> 'role');
    END IF;
    IF NOT EXISTS (
      SELECT FROM (SELECT slice AS owner UNION SELECT w.owner FROM cella.folds_of(op, n) w) w
      WHERE string_to_array(held, '-') <@ string_to_array(w.owner, '-')
    ) THEN
      RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
        'entry %s, of %s, stores a Ref from %s in the role %s, which %s declared; only the writes of %s, or of a graft joining it, store it, or %s declares a role of its own by cella.lets_ref(%L, <role>, <its words>, %L)',
        n, op, r ->> 'from', r ->> 'role', held, held, slice, f.kind, slice);
    END IF;
    -- The whole set drops what it no longer lists; a change, what it drops.
    IF r ? 'to' THEN
      DELETE FROM cella.ref x
      WHERE x.from_kind = f.kind AND x.from_id = f.id AND x.role = r ->> 'role'
        AND NOT EXISTS (SELECT FROM jsonb_array_elements(r -> 'to') e WHERE e = to_jsonb(x.to_kind || '/' || x.to_id));
    ELSE
      DELETE FROM cella.ref x
      WHERE x.from_kind = f.kind AND x.from_id = f.id AND x.role = r ->> 'role'
        AND EXISTS (SELECT FROM jsonb_array_elements(coalesce(r -> 'drop', '[]')) e WHERE e = to_jsonb(x.to_kind || '/' || x.to_id));
    END IF;
    FOR t IN SELECT (cella.ref_parts(n, e)).* FROM jsonb_array_elements(coalesce(r -> 'to', r -> 'add', '[]')) e LOOP
      IF NOT EXISTS (SELECT FROM cella.ref_kind k WHERE k.kind = t.kind) THEN
        RAISE EXCEPTION USING ERRCODE = '09000', MESSAGE = format(
          'entry %s stores a Ref to %s/%s, a kind no slice keeps; cella.lets_refer(%L, <owner>) in the migration of the slice keeping %s would allow it',
          n, t.kind, t.id, t.kind, t.kind);
      END IF;
      INSERT INTO cella.ref (from_kind, from_id, role, to_kind, to_id, entry)
      VALUES (f.kind, f.id, r ->> 'role', t.kind, t.id, n)
      ON CONFLICT DO NOTHING;
    END LOOP;
  END LOOP;
END
$$;
REVOKE EXECUTE ON FUNCTION cella.restate_refs(bigint, text, jsonb) FROM PUBLIC;

-- The log's trigger: a settled entry carrying `refs` restates them as it
-- is appended, by `submit` or `follow`, or copied into a fold's database.
CREATE FUNCTION cella.refs() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF NEW.settled AND jsonb_typeof(NEW.form) = 'object' AND NEW.form ? 'refs' THEN
    PERFORM cella.restate_refs(NEW.n, NEW.op, NEW.form -> 'refs');
  END IF;
  RETURN NULL;
END
$$;
REVOKE EXECUTE ON FUNCTION cella.refs() FROM PUBLIC;

CREATE TRIGGER refs AFTER INSERT ON cella.log FOR EACH ROW EXECUTE FUNCTION cella.refs();

-- The Refs to one record, newest first: each record storing one, by its
-- kind and id, its role and the role's words, and the entry that stored
-- it. The app reads the index only through it, and the web shell asks it
-- only of a record its reader has read, and resolves each record it
-- names through that record's collection as the reader, showing one they
-- do not read as restricted, by its role alone.
CREATE FUNCTION cella.linking(kind text, id text)
RETURNS TABLE (from_kind text, from_id text, role text, label text, entry bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT r.from_kind, r.from_id, r.role, x.label, r.entry
  FROM cella.ref r
  JOIN cella.ref_role x ON x.kind = r.from_kind AND x.role = r.role
  WHERE r.to_kind = linking.kind AND r.to_id = linking.id
  ORDER BY r.entry DESC, r.from_kind, r.from_id, r.role;
END;
REVOKE EXECUTE ON FUNCTION cella.linking(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.linking(text, text) TO cella_app;
