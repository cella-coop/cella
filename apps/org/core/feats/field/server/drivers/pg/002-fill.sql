-- Every record's field socket (architecture/plugins.md, "Custom fields"): a feat
-- whose records take custom fields plugs it for their kind, naming which
-- of its own powers covers setting a value on them, and field's own
-- command fills, allowed to whoever holds that power over the record's
-- circle, which circle-person's guard judges (`circle_person.hosted`).

SELECT cella.lets_socket('fields', 'field:value:fill', 'field');

-- Plugs the field socket for a kind of record, from the migration of the
-- feat keeping it, as itself: the types its records accept, some of
-- core's, which field keeps (`field.socket`); which of its own powers
-- covers setting a value on one; and `holder`, a function `(id text)
-- RETURNS jsonb` of its own schema giving a record's owning circle
-- (`cella.lets_plug`).
CREATE FUNCTION field.lets_fields(kind text, types text[], power text, holder regprocedure, owner text) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM cella.lets_plug('fields', lets_fields.kind, lets_fields.power, lets_fields.holder, lets_fields.owner);
  INSERT INTO field.socket (kind, types, owner) VALUES (lets_fields.kind, lets_fields.types, lets_fields.owner)
  ON CONFLICT ON CONSTRAINT socket_pkey DO UPDATE SET types = EXCLUDED.types WHERE field.socket.owner = EXCLUDED.owner;
END
$$;

REVOKE EXECUTE ON FUNCTION field.lets_fields(text, text[], text, regprocedure, text) FROM PUBLIC;

-- The circle a record holding a custom value is in now, as the holder its
-- kind's plug names finds it (`cella.host`), null for a record no feat
-- holds or one holding no value. Field's analytical contract reads each
-- value by it, never by the circle kept with the value at its fill, so a
-- record that moves circle takes its values with it (index.md,
-- "Analytical contract"). It runs as its owner, since the analytics role
-- that reads the contract reads no feat's table, and answers a circle
-- alone. No login may call it: `cella migrate` grants it to the analytics
-- role alone, as it grants the view that calls it, so no app connection
-- learns the circle of a record its read hides.
CREATE FUNCTION field.circled(ref text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  SELECT cella.host('field:value:fill', circled.ref) ->> 'circle'
  WHERE EXISTS (SELECT FROM field.value v WHERE v.record = circled.ref);
END;

REVOKE EXECUTE ON FUNCTION field.circled(text) FROM PUBLIC;

-- Its WHENs are field's rules, shared/models/rules.ts, compiled by its
-- driver, the fill the write made and its field written by hand at their
-- place, and its THENs their words; _tests/conformance.test.ts holds them
-- equal.

-- field:value:fill — whoever holds the power the record's feat names over
-- its circle sets a field's value on it: the fill the write made on the
-- record in its circle, of a field defined on the record's kind there,
-- holding a value of its type; circle-person's guard judges the power.
CREATE FUNCTION field.fills(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN p.kind IS NULL THEN 'the record takes no custom fields. Fill one on a record whose feat plugs the field socket.'
    WHEN v.id IS NULL OR v.record IS DISTINCT FROM x.record OR v.circle IS DISTINCT FROM x.circle
      THEN 'the write filled no field on the record. Fill it with this write.'
    WHEN f.kind IS DISTINCT FROM split_part(v.record, '/', 1) OR f.circle IS DISTINCT FROM v.circle
      THEN coalesce(v.field::text, 'none') || ' is not a field of ' || coalesce(split_part(v.record, '/', 1)::text, 'none') || ' in ' || coalesce(v.circle::text, 'none') || '. Fill one defined there.'
    WHEN NOT field.fits(f.type, v.value)
      THEN coalesce(v.field::text, 'none') || ' holds a ' || coalesce(f.type::text, 'none') || '. Give it one.'
  END
  FROM (SELECT payload ->> 'record' AS record, payload ->> 'filled' AS filled,
               cella.host('field:value:fill', payload ->> 'record') ->> 'circle' AS circle) x
  LEFT JOIN cella.plug p ON p.socket = 'fields' AND p.kind = split_part(x.record, '/', 1)
  LEFT JOIN field.value v ON v.id = x.filled
  LEFT JOIN field.field f ON f.id = v.field;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('field:value:fill', 'field.fills(jsonb)', 'field');

-- field:value:fill: the value set or cleared by `fold_filling`, as its
-- entry keeps it.
CREATE FUNCTION field.fold_fill(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  SELECT field.fold_filling(fold_fill.entry -> 'payload');
END;

SELECT cella.lets_fold('field:value:fill', 1, 'field.fold_fill(jsonb)', 'field');

-- The version of each domain event field's commands make, which the
-- notary stamps on each of their entries (architecture/record-changes.md, "Domain
-- events over time").
SELECT cella.lets_version('field:field:define', 'defined', 1);
SELECT cella.lets_version('field:value:fill', 'filled', 1);
