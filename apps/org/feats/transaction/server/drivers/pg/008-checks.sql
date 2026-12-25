-- The checks every line of the journal passes, whichever write posts it,
-- as the feats and grafts extending the journal register them: each is a
-- function of the line, `(transaction.line) → void`, that raises SQLSTATE
-- 09000 to refuse it. This feat knows none of them by name, and no
-- extender puts a trigger on the journal.
CREATE TABLE transaction.line_check (
  fn regprocedure PRIMARY KEY,
  owner text NOT NULL
);

-- Registers a check of every line posted. An extender's migration calls
-- it, and never inserts the row itself.
CREATE FUNCTION transaction.register_line_check(fn regprocedure, owner text) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO transaction.line_check (fn, owner) VALUES (register_line_check.fn, register_line_check.owner);
END;

REVOKE EXECUTE ON FUNCTION transaction.register_line_check(regprocedure, text) FROM PUBLIC;

-- Runs every check registered, before each line is inserted, in the order
-- of their owners and names, so the order is the same in every scope. Each
-- is called by the schema and name its function has, the line cast to the
-- type it was registered with, so a check overloaded under its name runs
-- the overload registered.
CREATE FUNCTION transaction.checks() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  call text;
BEGIN
  FOR call IN
    SELECT format('SELECT %I.%I($1::%s)', p.nspname, p.proname, p.proargtypes[0]::regtype)
    FROM transaction.line_check c
    CROSS JOIN LATERAL (SELECT p.proname, p.proargtypes, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = c.fn OFFSET 0) p
    ORDER BY c.owner, c.fn::text
  LOOP
    EXECUTE call USING NEW;
  END LOOP;
  RETURN NEW;
END
$$;

CREATE TRIGGER checks BEFORE INSERT ON transaction.line
  FOR EACH ROW EXECUTE FUNCTION transaction.checks();

GRANT SELECT ON transaction.line_check TO cella_app, cella_guards;

COMMENT ON TABLE transaction.line_check IS 'registry: the checks every journal line passes, as its extenders register them';

-- The checks every entry of the journal passes, whichever write posts it,
-- registered as the line checks are: each a function of the entry,
-- `(transaction.entry) → void`, that raises SQLSTATE 09000 to refuse it.
-- What concerns the entry as a whole, as its date does, is judged on the
-- entry's own row, never read back from the journal: a dry run reads as
-- its reader, who may not read the entry it is posting.
CREATE TABLE transaction.entry_check (
  fn regprocedure PRIMARY KEY,
  owner text NOT NULL
);

-- Registers a check of every entry posted. An extender's migration calls
-- it, and never inserts the row itself.
CREATE FUNCTION transaction.register_entry_check(fn regprocedure, owner text) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  INSERT INTO transaction.entry_check (fn, owner) VALUES (register_entry_check.fn, register_entry_check.owner);
END;

REVOKE EXECUTE ON FUNCTION transaction.register_entry_check(regprocedure, text) FROM PUBLIC;

-- Runs every entry check registered, before each entry is inserted, as
-- `checks` runs the line checks.
CREATE FUNCTION transaction.entry_checks() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  call text;
BEGIN
  FOR call IN
    SELECT format('SELECT %I.%I($1::%s)', p.nspname, p.proname, p.proargtypes[0]::regtype)
    FROM transaction.entry_check c
    CROSS JOIN LATERAL (SELECT p.proname, p.proargtypes, n.nspname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace WHERE p.oid = c.fn OFFSET 0) p
    ORDER BY c.owner, c.fn::text
  LOOP
    EXECUTE call USING NEW;
  END LOOP;
  RETURN NEW;
END
$$;

-- Named to fire after `numbers`, since a table's triggers fire in the
-- order of their names, so a check sees the entry's number.
CREATE TRIGGER passes BEFORE INSERT ON transaction.entry
  FOR EACH ROW EXECUTE FUNCTION transaction.entry_checks();

GRANT SELECT ON transaction.entry_check TO cella_app, cella_guards;

COMMENT ON TABLE transaction.entry_check IS 'registry: the checks every journal entry passes, as its extenders register them';
