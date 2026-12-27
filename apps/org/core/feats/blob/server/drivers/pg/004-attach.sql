-- Every record's attachments socket (architecture/plugins.md, "Attachments"): a
-- feat whose records take attachments plugs it for their kind, naming
-- which of its own powers covers attaching to them and the retention
-- class its attachments ride on, and blob's own command attaches, allowed
-- to whoever holds that power over the record's circle, which
-- circle-person's guard judges (`circle_person.hosted`).

-- The kinds of record that take attachments, each with the retention
-- class its attachments ride on and the feat keeping it.
CREATE TABLE blob.socket (
  kind text PRIMARY KEY CHECK (kind ~ '^[a-z][a-z0-9-]*$'),
  class text NOT NULL CHECK (class IN ('none', 'expense-receipt', 'payroll', 'profile')),
  owner text NOT NULL
);

COMMENT ON TABLE blob.socket IS 'registry: the kinds of record that take attachments, each with its attachments'' class, plugged by the feat keeping it';

-- Every reader reads it: which kinds take attachments is no one's data.
ALTER TABLE blob.socket ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
CREATE POLICY registry ON blob.socket FOR SELECT TO cella_app, cella_guards USING (true);

GRANT SELECT ON blob.socket TO cella_app, cella_guards;

SELECT cella.lets_socket('attachments', 'blob:attachment:attach', 'blob');

-- Plugs the attachments socket for a kind of record, from the migration
-- of the feat keeping it, as itself: which of its own powers covers
-- attaching to one, the class its attachments ride on, and `holder`, a
-- function `(id text) RETURNS jsonb` of its own schema giving a record's
-- owning circle and the person it concerns (`cella.lets_plug`).
CREATE FUNCTION blob.lets_attach(kind text, power text, class text, holder regprocedure, owner text) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM cella.lets_plug('attachments', lets_attach.kind, lets_attach.power, lets_attach.holder, lets_attach.owner);
  INSERT INTO blob.socket (kind, class, owner) VALUES (lets_attach.kind, lets_attach.class, lets_attach.owner)
  ON CONFLICT ON CONSTRAINT socket_pkey DO UPDATE SET class = EXCLUDED.class WHERE blob.socket.owner = EXCLUDED.owner;
END
$$;

REVOKE EXECUTE ON FUNCTION blob.lets_attach(text, text, text, regprocedure, text) FROM PUBLIC;

-- Its WHENs are blob's rules, shared/models/rules.ts, compiled by its
-- driver, but its last, by `blob.stored`, which it marks sqlOnly;
-- _tests/conformance.test.ts holds them equal, and each THEN its rule's
-- words.

-- blob:attachment:attach — whoever holds the power the record's feat
-- names over its circle attaches a blob to it, one they uploaded by this
-- write, of the class the record's kind takes and about the person it
-- concerns, tied to the record in its circle; circle-person's guard
-- judges the power.
CREATE FUNCTION blob.attaches(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN s.kind IS NULL
      THEN 'the record takes no attachments, or there is no such record of kind ' || coalesce(split_part(x.record, '/', 1)::text, 'none') || '. Attach to a record there is whose feat plugs the attachments socket.'
    WHEN a.id IS NULL
      THEN 'the blob ' || coalesce(x.blob::text, 'none') || ' is not attached to the record in its circle. Attach it with this write.'
    WHEN blob.stored(x.blob, s.class, CASE WHEN s.class = 'none' THEN NULL ELSE x.h ->> 'subject' END) IS NOT NULL
      THEN 'the blob ' || coalesce(x.blob::text, 'none') || ' was not uploaded by this write as the record''s (' || coalesce(blob.stored(x.blob, s.class, CASE WHEN s.class = 'none' THEN NULL ELSE x.h ->> 'subject' END)::text, 'none') || '). Upload it with this write, of the class its kind takes, about the person it concerns.'
  END
  FROM (SELECT payload ->> 'record' AS record, payload ->> 'blob' AS blob, payload ->> 'attachment' AS attachment,
               cella.host('blob:attachment:attach', payload ->> 'record') AS h) x
  LEFT JOIN blob.socket s ON s.kind = split_part(x.record, '/', 1)
  LEFT JOIN blob.attachment a ON a.id = x.attachment AND a.blob = x.blob AND a.record = x.record AND a.circle = x.h ->> 'circle';
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('blob:attachment:attach', 'blob.attaches(jsonb)', 'blob');

-- blob:attachment:attach: the blob stored and attached to its record, by
-- `fold_attaching`, as its entry keeps it.
CREATE FUNCTION blob.fold_attach(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  SELECT blob.fold_attaching((fold_attach.entry ->> 'n')::bigint, fold_attach.entry ->> 'actor',
                             (fold_attach.entry ->> 'date')::date, fold_attach.entry -> 'payload');
END;

SELECT cella.lets_fold('blob:attachment:attach', 1, 'blob.fold_attach(jsonb)', 'blob');

-- The version of the domain event blob's own command makes, which the
-- notary stamps on each of its entries (architecture/record-changes.md, "Domain events
-- over time"); a blob a host's write stores, `hosted`, the host's slice
-- registers for its op, since its fold makes it.
SELECT cella.lets_version('blob:attachment:attach', 'attached', 1);
