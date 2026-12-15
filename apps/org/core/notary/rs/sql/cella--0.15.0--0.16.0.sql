-- cella 0.15.0 to 0.16.0: the log keeps each entry's versions. A slice
-- registers the version of each domain event an op makes in
-- `cella.event_version`, by `cella.lets_version(op, event, version)` from
-- its migration, and the notary stamps each entry of the op with them, as
-- `$v` in its logged payload, under the payload's digest. An entry before
-- 0.16.0 holds no `$v`. `ALTER EXTENSION cella UPDATE` runs it, with the
-- 0.16.0 library loaded.

CREATE TABLE cella.event_version (
    op text NOT NULL,
    event text NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    owner text NOT NULL,
    PRIMARY KEY (op, event)
);
CREATE FUNCTION cella.lets_version(op text, event text, version integer) RETURNS void
LANGUAGE sql SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  INSERT INTO cella.event_version (op, event, version, owner)
  VALUES (lets_version.op, lets_version.event, lets_version.version, split_part(lets_version.op, ':', 1))
  ON CONFLICT ON CONSTRAINT event_version_pkey DO UPDATE SET version = excluded.version, owner = excluded.owner;
END;
REVOKE ALL ON cella.event_version FROM PUBLIC;
GRANT SELECT ON cella.event_version TO PUBLIC;
REVOKE EXECUTE ON FUNCTION cella.lets_version(text, text, integer) FROM PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.event_version', '');
