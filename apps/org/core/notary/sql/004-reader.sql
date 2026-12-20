-- Who reads: the person a connection reads for, and the row-level policies
-- every personal or sensitive table keeps on what they may see. The server
-- sets `cella.actor` from the session on each connection it hands out, and
-- `write` sets it again, with `cella.writing`, for its own transaction.

-- The person this transaction reads for, or null where no one is signed in.
CREATE FUNCTION cella.reader() RETURNS text
LANGUAGE sql STABLE
RETURN nullif(current_setting('cella.actor', true), '');

-- Whether this transaction is a write's. A write's state change sees the
-- whole of the state it changes, whoever asked for it: the notary judges
-- whether they may, and the state is the same whoever wrote it.
CREATE FUNCTION cella.writing() RETURNS boolean
LANGUAGE sql STABLE
RETURN coalesce(current_setting('cella.writing', true), '') = 'on';

-- The registries of who reads what, registered as literal rows: the
-- functions that say whether a member holds a power on a day, `(actor,
-- power, cents, about, day) → boolean`, over a record of the circle
-- `about` or, null, of none, which owning circles their mandates for
-- a power cover on a day, `(actor, power, day) → text[]`, and, where it
-- gives one, every circle an op's payload changes or binds, each with
-- the power asked over it, `(op, payload) → TABLE (circle text, power
-- text)`, as the power's guard resolves them, a core graft's; the powers that read a feat's
-- rows, `key` narrowing one to the rows the feat passes it, such as a
-- file's class; and the functions a graft registers to open a feat's rows
-- it joins to more readers, `(key, reader) → boolean`, each with, where
-- its graft gives one, the same answer as a set, `keys`, `(reader) →
-- text[]`, every key the function opens to that reader. Each is called by
-- the schema and name its function has, its arguments cast to the types
-- it was registered with, so a function overloaded under its name runs
-- the overload registered.
CREATE TABLE cella.authority (
  one boolean PRIMARY KEY DEFAULT true CHECK (one),
  fn regprocedure NOT NULL,
  covered regprocedure NOT NULL,
  owning regprocedure,
  owner text NOT NULL
);

CREATE TABLE cella.reading (
  what text NOT NULL,
  key text,
  power text NOT NULL,
  owner text NOT NULL,
  UNIQUE NULLS NOT DISTINCT (what, key, power)
);

CREATE TABLE cella.reach (
  what text NOT NULL,
  fn regprocedure NOT NULL,
  keys regprocedure,
  owner text NOT NULL,
  PRIMARY KEY (what, fn)
);

-- A reach is registered in the shape `reaches` and `reached` call it by:
-- `fn` of a key and a reader, answering a boolean, and `keys`, where
-- given, of a reader alone, answering the keys; refused where it is
-- registered, not where it is first read.
CREATE FUNCTION cella.reach_shape() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_proc p WHERE p.oid = NEW.fn AND p.pronargs = 2 AND p.prorettype = 'boolean'::regtype AND p.prokind = 'f') THEN
    RAISE EXCEPTION 'cella.reach: % opens rows of % one key at a time, so it is a function (key, reader) RETURNS boolean', NEW.fn, NEW.what;
  END IF;
  IF NEW.keys IS NOT NULL AND NOT EXISTS (SELECT FROM pg_catalog.pg_proc p WHERE p.oid = NEW.keys AND p.pronargs = 1 AND p.prorettype = 'text[]'::regtype AND p.prokind = 'f') THEN
    RAISE EXCEPTION 'cella.reach: % gives the keys of % that % opens, so it is a function (reader) RETURNS text[]', NEW.keys, NEW.what, NEW.fn;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER shape BEFORE INSERT OR UPDATE ON cella.reach FOR EACH ROW EXECUTE FUNCTION cella.reach_shape();

GRANT SELECT ON cella.authority, cella.reading, cella.reach TO PUBLIC;

-- Each registered function is called by the name its oid has, looked up
-- in the catalog by that oid alone (`LATERAL ... WHERE p.oid = ... OFFSET
-- 0`): a registry is never analyzed, so joined plainly to `pg_proc` the
-- planner guesses it holds a thousand rows and scans the whole catalog to
-- hash it, on every read every policy asks it of.

-- Whether the reader holds a power on the verdict date, as the authority
-- says, by a mandate whose scope covers the circle `about`, or by any
-- mandate where it names none; no one does where none is registered. It
-- runs as its owner, so the authority reads the seats and the members
-- past the row-level policies that ask it, as `covered` does.
CREATE FUNCTION cella.may(power text, about text DEFAULT NULL) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  call text;
  ok boolean;
BEGIN
  SELECT format('SELECT %I.%I($1::%s, $2::%s, NULL::%s, $3::%s, $4::%s)', p.nspname, p.proname,
           p.proargtypes[0]::regtype, p.proargtypes[1]::regtype, p.proargtypes[2]::regtype, p.proargtypes[3]::regtype, p.proargtypes[4]::regtype)
  INTO call
  FROM cella.authority a
  CROSS JOIN LATERAL (SELECT p.oid, p.proname, p.proargtypes, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = a.fn OFFSET 0) p;
  IF call IS NULL OR power IS NULL OR cella.reader() IS NULL THEN
    RETURN false;
  END IF;
  EXECUTE call INTO ok USING cella.reader(), may.power, may.about, cella.verdict_date();
  RETURN coalesce(ok, false);
END
$$;

-- The owning circles whose records the reader's mandates for a power
-- cover on the verdict date, as the authority says; none where no
-- authority is registered or no one reads.
CREATE FUNCTION cella.covered(power text) RETURNS text[]
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  call text;
  got text[];
BEGIN
  SELECT format('SELECT %I.%I($1::%s, $2::%s, $3::%s)', p.nspname, p.proname,
           p.proargtypes[0]::regtype, p.proargtypes[1]::regtype, p.proargtypes[2]::regtype)
  INTO call
  FROM cella.authority a
  CROSS JOIN LATERAL (SELECT p.oid, p.proname, p.proargtypes, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = a.covered OFFSET 0) p;
  IF call IS NULL OR power IS NULL OR cella.reader() IS NULL THEN
    RETURN '{}';
  END IF;
  EXECUTE call INTO got USING cella.reader(), covered.power, cella.verdict_date();
  RETURN coalesce(got, '{}');
END
$$;

-- The owning circles whose rows of `what` the reader reads by a power
-- its feat names as reading them, each by its mandates' scope. It does
-- not depend on the row, so a policy asks it once per query, as
-- `circle = ANY ((SELECT cella.circles(what))::text[])`.
CREATE FUNCTION cella.circles(what text) RETURNS text[]
LANGUAGE sql STABLE
RETURN ARRAY(
  SELECT DISTINCT c
  FROM cella.reading g, unnest(cella.covered(g.power)) c
  WHERE g.what = circles.what AND g.key IS NULL
  ORDER BY c
);

-- Whether the reader sees every row of `what`: this is a write's
-- transaction, or the role reading reads past row-level security (a
-- superuser's tools and tests, or a function running as its owner to sum
-- the whole). The server reads as `cella_app` whatever it logs in as.
-- It does not depend on the row, so a policy asks it once per query, as
-- `(SELECT cella.sees(what))`; a view that filters its rows by reader
-- asks it the same way. Anyone else reads the rows of the circles they
-- read in, `cella.circles`.
CREATE FUNCTION cella.sees(what text) RETURNS boolean
LANGUAGE sql STABLE
RETURN cella.writing()
  OR (SELECT r.rolsuper OR r.rolbypassrls FROM pg_catalog.pg_roles r WHERE r.rolname = current_user);

-- Whether the reader reaches one row of `what` beyond their own, by the
-- key its feat passes: a power that reads rows of that key, or a graft's
-- function that opens the row to them.
CREATE FUNCTION cella.reaches(what text, key text) RETURNS boolean
LANGUAGE plpgsql STABLE AS $$
DECLARE
  call text;
  ok boolean;
BEGIN
  IF cella.reader() IS NULL THEN
    RETURN false;
  END IF;
  IF EXISTS (SELECT FROM cella.reading g WHERE g.what = reaches.what AND g.key = reaches.key AND cella.may(g.power)) THEN
    RETURN true;
  END IF;
  FOR call IN
    SELECT format('SELECT %I.%I($1::%s, $2::%s)', p.nspname, p.proname, p.proargtypes[0]::regtype, p.proargtypes[1]::regtype)
    FROM cella.reach x
    CROSS JOIN LATERAL (SELECT p.oid, p.proname, p.proargtypes, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = x.fn OFFSET 0) p
    WHERE x.what = reaches.what
    ORDER BY x.owner
  LOOP
    EXECUTE call INTO ok USING reaches.key, cella.reader();
    IF ok THEN
      RETURN true;
    END IF;
  END LOOP;
  RETURN false;
END
$$;

-- The keys of `what` the reader reaches beyond their own, as a set: those
-- of the powers they hold that read rows of a key, and every key each
-- graft's reach opens to them, by its `keys`. A key is in it exactly where
-- `reaches` answers true for it, but it does not depend on the row, so a
-- policy asks it once per query, as
-- `<column> = ANY ((SELECT cella.reached(what))::text[])`. A reach
-- registered with no `keys` opens rows one key at a time only, so asking
-- the set of its `what` is refused, never answered short.
CREATE FUNCTION cella.reached(what text) RETURNS text[]
LANGUAGE plpgsql STABLE AS $$
DECLARE
  r record;
  got text[];
  out text[];
BEGIN
  IF cella.reader() IS NULL THEN
    RETURN '{}';
  END IF;
  out := ARRAY(SELECT g.key FROM cella.reading g WHERE g.what = reached.what AND g.key IS NOT NULL AND cella.may(g.power));
  FOR r IN
    SELECT x.fn, CASE WHEN p.oid IS NOT NULL THEN format('SELECT %I.%I($1::%s)', p.nspname, p.proname, p.proargtypes[0]::regtype) END AS call
    FROM cella.reach x
    LEFT JOIN LATERAL (SELECT p.oid, p.proname, p.proargtypes, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = x.keys OFFSET 0) p ON true
    WHERE x.what = reached.what
    ORDER BY x.owner
  LOOP
    IF r.call IS NULL THEN
      RAISE EXCEPTION 'cella.reached: % reaches rows of % one key at a time; registering its keys in cella.reach would let them be read as a set', r.fn, reached.what;
    END IF;
    EXECUTE r.call INTO got USING cella.reader();
    out := out || coalesce(got, '{}');
  END LOOP;
  RETURN ARRAY(SELECT DISTINCT k FROM unnest(out) k WHERE k IS NOT NULL ORDER BY k);
END
$$;

-- The log's form, the payload with commitments in place of personal
-- values, is the owner's: every other column stays everyone's.
REVOKE SELECT ON cella.log FROM PUBLIC;
GRANT SELECT (n, op, actor, date, payload, receipt, guards, prev, hash, sig, cause, cause_hash, settled) ON cella.log TO PUBLIC;

-- Every circle an op's item changes or binds, each with the power asked
-- over it, as the power's guard resolved them when the write was made, by
-- the authority's `owning`: first the owning circle of the record it
-- concerns, read from the record where the op's slice registered how,
-- otherwise the circle the item names, and the root's where it names
-- none, by the op's power; then the circle of each record its link binds,
-- by the power that record's feat names; a circle null where its record
-- is not there to read. Where no authority gives `owning`, one row: the
-- circle the item names, null where it names none, by the op's power.
CREATE FUNCTION cella.owning(op text, item jsonb) RETURNS TABLE (circle text, power text)
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  call text;
BEGIN
  SELECT format('SELECT o.circle, o.power FROM %I.%I($1::%s, $2::%s) o(circle, power)', p.nspname, p.proname, p.proargtypes[0]::regtype, p.proargtypes[1]::regtype)
  INTO call
  FROM cella.authority a
  CROSS JOIN LATERAL (SELECT p.oid, p.proname, p.proargtypes, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = a.owning OFFSET 0) p;
  IF call IS NULL THEN
    RETURN QUERY SELECT owning.item ->> 'circle', (SELECT w.power FROM cella.power w WHERE w.op = owning.op);
    RETURN;
  END IF;
  RETURN QUERY EXECUTE call USING owning.op, owning.item;
END
$$;

-- An entry's payload, its commitments opened, for the reader who may read
-- it: who wrote it, the person every commitment in it is about where it
-- makes one, or a holder of every power `owning` gives over its circle
-- for each of its applied items, the owning circle of the record it
-- concerns by its op's power and each record it binds by that record's,
-- resolved before the power is asked; null for anyone else, so an entry that
-- commits to no one opens to its writer and its power's holders alone, a
-- mandate scoped to one circle opens that circle's entries and no
-- other's, and an entry an item of which concerns a record whose circle
-- cannot be resolved opens to no holder. The app's only way to the vault.
CREATE FUNCTION cella.disclosed(n bigint) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  e record;
BEGIN
  -- An effect has no receipt: its commitments are its decision's, the
  -- last entry before it with one, since a write's entries are consecutive.
  SELECT l.op, l.actor, l.form,
         coalesce(l.receipt, (SELECT d.receipt FROM cella.log d WHERE d.n < l.n AND d.receipt IS NOT NULL ORDER BY d.n DESC LIMIT 1)) AS receipt
  INTO e FROM cella.log l WHERE l.n = disclosed.n;
  IF NOT FOUND OR cella.reader() IS NULL THEN
    RETURN NULL;
  END IF;
  IF e.actor = cella.reader()
    OR (EXISTS (SELECT FROM vault.secret s WHERE s.receipt = e.receipt)
        AND NOT EXISTS (SELECT FROM vault.secret s WHERE s.receipt = e.receipt AND s.subject <> cella.reader()))
    OR coalesce((SELECT bool_and(CASE WHEN o.circle IS NULL OR o.power IS NULL THEN false ELSE cella.may(o.power, o.circle) END)
                 FROM cella.items(e.form) i(item)
                 CROSS JOIN LATERAL cella.owning(e.op, i.item) o
                 WHERE EXISTS (SELECT FROM cella.power p WHERE p.op = e.op)), false) THEN
    RETURN cella.opened(disclosed.n);
  END IF;
  RETURN NULL;
END
$$;

-- The ids of the records the entries `ns` are about, by the name each
-- entry's form holds each under, each with the table a record of that
-- name is a row of: every plain text or number under its op's thing, the
-- middle of `feat:thing:verb`, a row of its slice's table of that name,
-- or under a slice its op names, each feat a graft's name joins, a row of
-- that feat's table of its own name, where both name it the one whose
-- table is there; and the column that table's rows are keyed by, its
-- primary key of one column. Both are null where the slice keeps no such
-- table of that name. Never a commitment, an object, nor any other of the
-- form's values. It runs as its owner, since the form is the owner's, and
-- tells its caller every id, so it is the app's alone, which returns none
-- to a reader: `cella.records` keeps those its reader reads, and the wake
-- tells each record's open pages.
CREATE FUNCTION cella.named(ns bigint[]) RETURNS TABLE (n bigint, key text, id text, tab regclass, col text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
  SELECT DISTINCT ON (l.n, k.key) l.n, k.key, l.form ->> k.key, t.tab, t.col
  FROM cella.log l
  CROSS JOIN LATERAL (
    SELECT split_part(l.op, ':', 2) AS key, replace(split_part(l.op, ':', 1), '-', '_') AS schema, 0 AS place
    UNION ALL
    SELECT f, f, 1 FROM unnest(string_to_array(split_part(l.op, ':', 1), '-')) f
  ) k
  CROSS JOIN LATERAL (
    SELECT c.oid::regclass AS tab, a.attname::text AS col
    FROM pg_class c
    JOIN pg_namespace s ON s.oid = c.relnamespace
    JOIN pg_index i ON i.indrelid = c.oid AND i.indisprimary AND i.indnkeyatts = 1
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = i.indkey[0]
    WHERE s.nspname = k.schema AND c.relname = k.key AND c.relkind IN ('r', 'p')
    UNION ALL SELECT NULL, NULL
    LIMIT 1
  ) t
  WHERE l.n = ANY (named.ns) AND jsonb_typeof(l.form -> k.key) IN ('string', 'number')
  ORDER BY l.n, k.key, t.tab IS NULL, k.place
$$;

-- Which of `ids` the reader reads in `tab`, by its key `col`: one read of
-- the table as the reader, its row-level policies deciding, so what they
-- ask of the reader is asked once, however many ids. None where the
-- reader's role may not read the table at all.
CREATE FUNCTION cella.readable(tab regclass, col text, ids text[]) RETURNS text[]
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  got text[];
BEGIN
  IF tab IS NULL OR NOT has_table_privilege(tab, 'SELECT') THEN
    RETURN '{}';
  END IF;
  EXECUTE format('SELECT array_agg(%I::text) FROM %s WHERE %I::text = ANY ($1)', col, tab, col) INTO got USING ids;
  RETURN coalesce(got, '{}');
END
$$;

-- The ids of the records each of the entries `ns` is about that its
-- reader reads, by the name its form holds each under, as `cella.named`
-- gives them: each looked up in its table as the reader, its record's own
-- row-level policies deciding, as a Ref resolves through its collection's
-- read, each table read once for every id the entries name in it. An id
-- they cannot read, or whose name no table keeps, is left out and its
-- name kept with null, so Activity says the entry is about a record its
-- reader cannot read, from its op alone, and nothing tells them it
-- exists. An entry about no record has no row.
CREATE FUNCTION cella.records(ns bigint[]) RETURNS TABLE (n bigint, records jsonb)
LANGUAGE sql STABLE
SET search_path = pg_catalog, pg_temp AS $$
  WITH m AS MATERIALIZED (SELECT * FROM cella.named(ns)),
  r AS MATERIALIZED (
    SELECT g.tab, x.id
    FROM (SELECT tab, col, array_agg(DISTINCT id) AS ids FROM m WHERE tab IS NOT NULL GROUP BY tab, col) g
    CROSS JOIN LATERAL unnest(cella.readable(g.tab, g.col, g.ids)) x(id)
  )
  SELECT m.n, jsonb_object_agg(m.key, CASE WHEN r.id IS NOT NULL THEN to_jsonb(m.id) END)
  FROM m LEFT JOIN r ON r.tab = m.tab AND r.id = m.id
  GROUP BY m.n
$$;

-- The same of one entry, `{}` where it is about no record.
CREATE FUNCTION cella.records(n bigint) RETURNS jsonb
LANGUAGE sql STABLE
SET search_path = pg_catalog, pg_temp
RETURN coalesce((SELECT x.records FROM cella.records(ARRAY[records.n]) x), '{}');

REVOKE EXECUTE ON FUNCTION cella.named(bigint[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.named(bigint[]) TO cella_app;

REVOKE EXECUTE ON FUNCTION cella.opened(bigint) FROM cella_app;
REVOKE EXECUTE ON FUNCTION cella.disclosed(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.disclosed(bigint) TO cella_app;
