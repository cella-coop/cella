-- cella 0.21.0 to 0.22.0: the scope's own write, the one kind no person
-- signs (`cella.begin_as_scope`), the ops a slice lets the scope sign
-- (`cella.scope_acts`, `cella.lets_scope_act`) and `cella.by_scope()`,
-- which a guard reads. `ALTER EXTENSION cella UPDATE` runs it; it adds a
-- table and three functions alone.

CREATE TABLE cella.scope_acts (
    op text PRIMARY KEY,
    owner text NOT NULL
);
CREATE FUNCTION cella.lets_scope_act(op text) RETURNS void
LANGUAGE sql SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  INSERT INTO cella.scope_acts (op, owner) VALUES (lets_scope_act.op, split_part(lets_scope_act.op, ':', 1))
  ON CONFLICT ON CONSTRAINT scope_acts_pkey DO NOTHING;
END;
REVOKE ALL ON cella.scope_acts FROM PUBLIC;
GRANT SELECT ON cella.scope_acts TO PUBLIC;
REVOKE EXECUTE ON FUNCTION cella.lets_scope_act(text) FROM PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.scope_acts', '');

CREATE FUNCTION cella.begin_as_scope(
	"op" TEXT,
	"request" jsonb
) RETURNS jsonb
STRICT VOLATILE
LANGUAGE c
AS 'MODULE_PATHNAME', 'begin_as_scope_wrapper';

CREATE FUNCTION cella.by_scope() RETURNS bool
STRICT STABLE
LANGUAGE c
AS 'MODULE_PATHNAME', 'by_scope_wrapper';
