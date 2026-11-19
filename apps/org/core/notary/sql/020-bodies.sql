-- A body's personal mode (core body's index.md, "Personal bodies"): a
-- slice declares its collection's body personal by registering the
-- record's `body` column in `cella.personal`, and every feat that keeps a
-- body saves and folds it through the two functions below, so a body so
-- registered enters the log as its commitment, its snapshot in the vault
-- under whom the record is about, and any other as written.

-- The registered personal body of a table, if any: its field and the
-- column naming its subject.
CREATE FUNCTION cella.body_personal(record regclass) RETURNS TABLE (field text, subject text)
LANGUAGE sql STABLE SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT p.schema || '.' || p.tab || '.' || p.col, p.subject
  FROM cella.personal p
  JOIN pg_class c ON c.relname = p.tab
  JOIN pg_namespace s ON s.oid = c.relnamespace AND s.nspname = p.schema
  WHERE c.oid = body_personal.record AND p.col = 'body';
END;

-- The subject of the record `id` of a table whose personal body names it
-- by `subject`, its id in the column `key`, as text; refused where the
-- record names none, since a personal value is sealed under someone.
CREATE FUNCTION cella.body_subject(record regclass, key text, id text, subject text) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  who text;
BEGIN
  EXECUTE format('SELECT %I::text FROM %s WHERE %I::text = $1', subject, record, key) INTO who USING id;
  IF who IS NULL THEN
    RAISE EXCEPTION 'cella: % % has a personal body and names no one in %, whose it is', record, id, subject;
  END IF;
  RETURN who;
END
$$;

-- A body's save as its entry carries it, the save's handler handing it
-- the record's table, the column its id is in, the id and the snapshot
-- the row now holds: the snapshot in hex where the table's body is not
-- registered personal, else marked personal under the row's subject, so
-- `cella.submit` seals it in the vault and the entry keeps its
-- commitment alone. Read as the handler's transaction reads, by the app.
CREATE FUNCTION cella.body_logged(record regclass, key text, id text, snapshot bytea) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  p record;
BEGIN
  IF snapshot IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT * INTO p FROM cella.body_personal(record);
  IF NOT FOUND THEN
    RETURN to_jsonb(encode(snapshot, 'hex'));
  END IF;
  RETURN jsonb_build_object('$personal', jsonb_build_object(
    'field', p.field, 'subject', cella.body_subject(record, key, id, p.subject), 'value', encode(snapshot, 'hex')));
END
$$;
REVOKE EXECUTE ON FUNCTION cella.body_personal(regclass), cella.body_subject(regclass, text, text, text),
  cella.body_logged(regclass, text, text, bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.body_personal(regclass), cella.body_subject(regclass, text, text, text),
  cella.body_logged(regclass, text, text, bytea) TO cella_app;

-- A body's save as its fold writes it, from the snapshot entry `n`
-- keeps: in hex, the snapshot itself; as its commitment, which only a
-- body registered personal may be, the commitment kept by
-- `cella.commits` under the record's subject and the body null, as a
-- folded scope opens no commitment. A superuser's, as the fold is.
CREATE FUNCTION cella.body_folded(record regclass, key text, id text, n bigint, logged jsonb) RETURNS bytea
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  p record;
BEGIN
  IF logged IS NULL OR jsonb_typeof(logged) = 'null' THEN
    RETURN NULL;
  ELSIF jsonb_typeof(logged) = 'string' THEN
    RETURN decode(logged #>> '{}', 'hex');
  END IF;
  SELECT * INTO p FROM cella.body_personal(record);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'cella: entry % keeps the body of % % as %, but its body is not registered personal', n, record, id, logged;
  END IF;
  PERFORM cella.commits(p.field, cella.body_subject(record, key, id, p.subject), n, logged);
  RETURN NULL;
END
$$;
REVOKE EXECUTE ON FUNCTION cella.body_folded(regclass, text, text, bigint, jsonb) FROM PUBLIC;

-- Whether the record `id` of a table, its id in the column `key`, has a
-- personal body its subject's class has been erased of in full: the
-- erasure redacted the body and destroyed the key of every snapshot of
-- it, so its page reads it as erased, never as a body yet to write. A
-- class only restricted, kept by law, still reads. Read as the page
-- reads, by the app.
CREATE FUNCTION cella.body_erased(record regclass, key text, id text) RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  p record;
  who text;
BEGIN
  SELECT x.subject, x.class INTO p
  FROM cella.personal x
  JOIN pg_class c ON c.relname = x.tab
  JOIN pg_namespace s ON s.oid = c.relnamespace AND s.nspname = x.schema
  WHERE c.oid = body_erased.record AND x.col = 'body';
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  EXECUTE format('SELECT %I::text FROM %s WHERE %I::text = $1', p.subject, record, key) INTO who USING id;
  RETURN who IS NOT NULL AND EXISTS (
    SELECT 1 FROM vault.erased e WHERE e.subject = who AND e.class = p.class AND NOT e.restricted);
END
$$;
REVOKE EXECUTE ON FUNCTION cella.body_erased(regclass, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.body_erased(regclass, text, text) TO cella_app;
