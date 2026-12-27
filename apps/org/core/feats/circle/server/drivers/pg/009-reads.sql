-- Reading follows the mandates: a person reads a record only by a mandate
-- whose scope covers its owning circle. `read` is the read group's power,
-- which no action needs: a mandate for it reads every record its scope
-- covers. A power a feat names as reading its rows in `cella.reading`
-- reads them too, by its scope (`cella.circles`).

-- The owning circles whose records of the feats `what` the reader reads
-- in: those their mandates for `read` cover, and those a power the feats
-- name covers. It does not depend on the row, so a policy asks it once
-- per query, as `circle = ANY ((SELECT circle.reads(what))::text[])`.
-- It asks `covered` in a subquery, so the planner, guessing how many
-- circles it unnests, does not run it once more to count them.
CREATE FUNCTION circle.reads(what text[]) RETURNS text[]
LANGUAGE sql STABLE
RETURN ARRAY(
  SELECT DISTINCT c
  FROM (
    SELECT unnest((SELECT cella.covered('read')))
    UNION ALL
    SELECT unnest(cella.circles(w)) FROM unnest(reads.what) w
  ) x(c)
  ORDER BY c
);

-- Whether the session reads the whole: a write's transaction, or a
-- session whose role, the one it set or else its login, is a superuser or
-- bypasses row-level security. It asks the session's role, never the
-- current user, so a SECURITY DEFINER function asks it of its caller,
-- where `cella.sees`, asking the current user, answers for the
-- function's owner; and a server that logs in as the owner and sets the
-- role `cella_app` reads as the app. A definer function that filters
-- its rows by its reader's test reads it in place of `cella.sees`, as
-- `(SELECT circle.whole())`.
CREATE FUNCTION circle.whole() RETURNS boolean
LANGUAGE sql STABLE
RETURN cella.writing()
  OR (SELECT r.rolsuper OR r.rolbypassrls FROM pg_catalog.pg_roles r
      WHERE r.rolname = coalesce(nullif(current_setting('role'), 'none'), session_user));

-- The schemas of core and the notary, whose tables no slice makes.
CREATE FUNCTION circle.cored(schema text) RETURNS boolean
LANGUAGE sql IMMUTABLE
RETURN schema IN ('cella', 'vault', 'migration', 'public', 'information_schema', 'circle', 'person', 'policy', 'analytics')
  OR schema LIKE 'pg\_%';

-- Every table a feat or a graft makes is under row-level security as it
-- is made, enabled and forced, so its owner too is under its policies
-- unless it is a superuser, whom Postgres exempts from every one. A table
-- that names its owning circle takes the policy `circle`, which lets a
-- reader see a row of a circle they read in, the feats whose table it is
-- read from its schema's name, a graft's each feat it joins; a write's
-- transaction sees the whole (`cella.sees`), and the guards role reads
-- the whole. A table a person's data is in drops `circle` for a policy of
-- its own, which `read` opens nothing of. A table that names none is a
-- registry, the same in every scope (`feat-check` refuses any other), and
-- takes the policy `registry`, which every reader reads, until a graft
-- declares it a link table: then it takes `ends` in its place.
--
-- A graft's link table, whose rows link records of the feats it joins and
-- are no records of their own, names no circle and declares its ends,
-- commented 'link: <column> = <schema>.<table>.<key>, …'. As the comment
-- is made, its policy is `ends`, an AND of one EXISTS per end, each
-- reading the end's table as the reader, under that end's own row-level
-- policies, so a row reads where every end reads; an end left null reads
-- where the others do. A write's transaction sees the whole, and the
-- guards role reads the whole. A link declared on a table that names a
-- circle, or keeps a copy of one in a column of any name keyed into
-- circle.circle, is refused: a link keeps no circle of its own.
--
-- Beside `ends`, a link table takes `ends_links`, for `cella_links`
-- alone: an OR of the same EXISTS, so a row reads to that role where any
-- end reads. The role logs in as no one and is a member of the app role,
-- so every end reads to it under the app role's own policies, as the
-- reader `cella.actor` names; it owns `circle.linked_as_reader`, which
-- `circle.linked` calls, the one way the app reads a link by any of its
-- ends.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cella_links') THEN
    CREATE ROLE cella_links NOLOGIN NOSUPERUSER NOBYPASSRLS INHERIT NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;
GRANT cella_app TO cella_links;

CREATE FUNCTION circle.scoped() RETURNS event_trigger LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  made record;
  linked record;
  e record;
  test text;
  either text;
BEGIN
  FOR made IN
    SELECT DISTINCT d.objid::regclass AS t, d.schema_name AS s
    FROM pg_event_trigger_ddl_commands() d
    WHERE d.command_tag = 'CREATE TABLE' AND d.object_type = 'table' AND NOT d.in_extension
      AND NOT circle.cored(d.schema_name)
      AND NOT EXISTS (SELECT FROM pg_policy p WHERE p.polrelid = d.objid AND p.polname IN ('circle', 'registry'))
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY', made.t);
    IF EXISTS (
      SELECT FROM pg_attribute a
      WHERE a.attrelid = made.t AND a.attname = 'circle' AND a.attnum > 0 AND NOT a.attisdropped
    ) THEN
      EXECUTE format(
        'CREATE POLICY circle ON %s TO cella_app USING ((SELECT cella.sees(%L)) OR circle = ANY ((SELECT circle.reads(%L))::text[])) WITH CHECK (true)',
        made.t, made.s, string_to_array(made.s, '_')
      );
      EXECUTE format('CREATE POLICY circle_guards ON %s FOR SELECT TO cella_guards USING (true)', made.t);
    ELSE
      EXECUTE format('CREATE POLICY registry ON %s TO cella_app USING (true) WITH CHECK (true)', made.t);
      EXECUTE format('CREATE POLICY registry_guards ON %s FOR SELECT TO cella_guards USING (true)', made.t);
    END IF;
  END LOOP;
  FOR linked IN
    SELECT DISTINCT d.objid::regclass AS t, n.nspname AS s, c.relname AS r, obj_description(d.objid, 'pg_class') AS said
    FROM pg_event_trigger_ddl_commands() d
    JOIN pg_class c ON c.oid = d.objid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE d.command_tag = 'COMMENT' AND d.object_type = 'table' AND NOT d.in_extension
      AND NOT circle.cored(n.nspname)
  LOOP
    IF linked.said IS NULL OR linked.said NOT LIKE 'link:%' THEN
      IF EXISTS (SELECT FROM pg_policy p WHERE p.polrelid = linked.t AND p.polname = 'ends') THEN
        RAISE EXCEPTION '% is a link, and a comment that declares no ends would leave it read by none: comment it ''link: <column> = <schema>.<table>.<key>, …''', linked.t;
      END IF;
      CONTINUE;
    END IF;
    IF EXISTS (
      SELECT FROM pg_attribute a
      WHERE a.attrelid = linked.t AND a.attname = 'circle' AND a.attnum > 0 AND NOT a.attisdropped
    ) THEN
      RAISE EXCEPTION '% names a circle, so it is no link: a link keeps no circle of its own and reads where every end reads; drop its circle', linked.t;
    END IF;
    SELECT a.attname INTO either
    FROM pg_constraint k
    JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = ANY (k.conkey)
    WHERE k.conrelid = linked.t AND k.contype = 'f' AND k.confrelid = 'circle.circle'::regclass
    LIMIT 1;
    IF either IS NOT NULL THEN
      RAISE EXCEPTION '% keeps a copy of a circle in %, keyed into circle.circle, so it is no link: a link keeps no circle of its own and reads where every end reads; drop %', linked.t, either, either;
    END IF;
    test := NULL;
    either := NULL;
    FOR e IN
      SELECT x.said, regexp_match(btrim(x.said), '^([a-z_][a-z0-9_]*)\s*=\s*([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)\.([a-z_][a-z0-9_]*)$') AS m
      FROM regexp_split_to_table(substr(linked.said, 6), ',') x(said)
    LOOP
      IF e.m IS NULL THEN
        RAISE EXCEPTION 'the link on % says ''%'': declare each end as <column> = <schema>.<table>.<key>, the ends parted by commas', linked.t, btrim(e.said);
      END IF;
      IF NOT EXISTS (
        SELECT FROM pg_attribute a
        WHERE a.attrelid = linked.t AND a.attname = e.m[1] AND a.attnum > 0 AND NOT a.attisdropped
      ) THEN
        RAISE EXCEPTION 'the link on % names its column %, which it lacks', linked.t, e.m[1];
      END IF;
      test := concat_ws(' AND ', test, format(
        CASE WHEN (SELECT a.attnotnull FROM pg_attribute a WHERE a.attrelid = linked.t AND a.attname = e.m[1])
          THEN 'EXISTS (SELECT FROM %1$I.%2$I e WHERE e.%3$I = %4$I.%5$I.%6$I)'
          ELSE '(%4$I.%5$I.%6$I IS NULL OR EXISTS (SELECT FROM %1$I.%2$I e WHERE e.%3$I = %4$I.%5$I.%6$I))'
        END,
        e.m[2], e.m[3], e.m[4], linked.s, linked.r, e.m[1]
      ));
      either := concat_ws(' OR ', either, format(
        '(%4$I.%5$I.%6$I IS NOT NULL AND EXISTS (SELECT FROM %1$I.%2$I e WHERE e.%3$I = %4$I.%5$I.%6$I))',
        e.m[2], e.m[3], e.m[4], linked.s, linked.r, e.m[1]
      ));
    END LOOP;
    EXECUTE format('DROP POLICY IF EXISTS registry ON %s', linked.t);
    EXECUTE format('DROP POLICY IF EXISTS registry_guards ON %s', linked.t);
    EXECUTE format('DROP POLICY IF EXISTS ends ON %s', linked.t);
    EXECUTE format('DROP POLICY IF EXISTS ends_guards ON %s', linked.t);
    EXECUTE format('DROP POLICY IF EXISTS ends_links ON %s', linked.t);
    EXECUTE format(
      'CREATE POLICY ends ON %s TO cella_app USING ((SELECT cella.sees(%L)) OR (%s)) WITH CHECK (true)',
      linked.t, linked.s, test
    );
    EXECUTE format('CREATE POLICY ends_guards ON %s FOR SELECT TO cella_guards USING (true)', linked.t);
    EXECUTE format('CREATE POLICY ends_links ON %s FOR SELECT TO cella_links USING (%s)', linked.t, either);
  END LOOP;
END
$$;
REVOKE EXECUTE ON FUNCTION circle.scoped() FROM PUBLIC;

CREATE EVENT TRIGGER scoped ON ddl_command_end
  WHEN TAG IN ('CREATE TABLE', 'COMMENT')
  EXECUTE FUNCTION circle.scoped();

-- A link as a Ref resolves (architecture/grafts.md, "Permission propagation"):
-- the rows of the link table `link`'s type names, `NULL::<schema>.<table>`,
-- any end of which its reader reads. It runs as `cella_links`, whom
-- every end's own row-level policies judge as the reader and the link's
-- `ends_links` lets read a row where any end reads, so it shows no row
-- the reader reads no end of. A table `circle.scoped` made no link is
-- refused. A query reading it reads each end through its feat's
-- published query, as its reader, and shows one that finds no row as
-- Restricted. A reader who sees every row, a write's transaction or a
-- superuser's tools and tests (`cella.sees`), reads every row of it, as
-- they read every other table: the link table itself, not as
-- `cella_links`, which would judge them as no reader at all.
CREATE FUNCTION circle.link_table(link anyelement) RETURNS regclass
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  t regclass;
BEGIN
  SELECT c.oid INTO t
  FROM pg_class c JOIN pg_policy p ON p.polrelid = c.oid AND p.polname = 'ends_links'
  WHERE c.reltype = pg_typeof(link);
  IF t IS NULL THEN
    RAISE EXCEPTION '% is no link table: circle.linked reads only a table commented ''link: <column> = <schema>.<table>.<key>, …''', pg_typeof(link)
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
  RETURN t;
END
$$;

CREATE FUNCTION circle.linked_as_reader(link anyelement) RETURNS SETOF anyelement
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  RETURN QUERY EXECUTE format('SELECT * FROM %s', circle.link_table(link));
END
$$;
ALTER FUNCTION circle.linked_as_reader(anyelement) OWNER TO cella_links;
COMMENT ON FUNCTION circle.linked_as_reader(anyelement) IS 'audience: readers of any end of the link: a link table''s rows, each where its reader reads one of its ends, under that end''s own row-level policies';
REVOKE EXECUTE ON FUNCTION circle.linked_as_reader(anyelement) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION circle.linked_as_reader(anyelement) TO cella_app;

CREATE FUNCTION circle.linked(link anyelement) RETURNS SETOF anyelement
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  t regclass := circle.link_table(link);
BEGIN
  IF cella.sees(t::text) THEN
    RETURN QUERY EXECUTE format('SELECT * FROM %s', t);
  ELSE
    RETURN QUERY SELECT * FROM circle.linked_as_reader(link);
  END IF;
END
$$;

-- The tables of the feats and the grafts, and of core's structure, that
-- escape the reading rule:
-- each not under row-level security, enabled and forced, or with no
-- policy by which the app role reads it. `cella migrate` fails a run that
-- leaves any.
CREATE FUNCTION circle.unsecured() RETURNS SETOF text
LANGUAGE sql STABLE
SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT c.oid::regclass::text || CASE
      WHEN NOT c.relrowsecurity THEN ' is not under row-level security'
      WHEN NOT c.relforcerowsecurity THEN ' does not force row-level security'
      ELSE ' has no policy the app role reads by'
    END
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p') AND (NOT circle.cored(n.nspname) OR n.nspname IN ('circle', 'person', 'policy'))
    AND NOT EXISTS (SELECT FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
    AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity OR NOT EXISTS (
      SELECT FROM pg_policy p
      WHERE p.polrelid = c.oid AND p.polpermissive AND p.polcmd IN ('r', '*')
        AND (p.polroles = '{0}' OR (SELECT oid FROM pg_roles WHERE rolname = 'cella_app') = ANY (p.polroles))
    ))
  ORDER BY 1;
END;
