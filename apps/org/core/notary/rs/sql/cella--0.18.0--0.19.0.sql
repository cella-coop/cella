-- cella 0.18.0 to 0.19.0: only a write the notary began, its signature
-- checked, reads as writing. `cella.begin` takes the envelope `submit`
-- takes, `{request, device, salt, nonce, sig}`, and checks its signature
-- and its nonce, and that the keyring holds its device, before it opens
-- the write, which reads as a write's; an op `cella.enrols` lists, whose
-- write enrols the device that signs it (`cella.lets_enrol`), begins with
-- a device the keyring does not hold yet and reads as its reader, and on
-- an empty log no keyring is asked; `cella.rehearse`
-- opens a dry run's write, unsigned, which reads as its reader and which
-- no `submit` settles; and `cella.writing()` is the notary's own begun
-- state, or a superuser's `cella.writing`, never a setting the app's role
-- can set. A database whose migrations made `cella.writing()` is rebuilt,
-- as every database is until launch. `ALTER EXTENSION cella UPDATE` runs
-- it, with the 0.19.0 library loaded.

DROP FUNCTION cella.begin(text, text, bytea);
CREATE FUNCTION cella.begin(op text, actor text, signed jsonb) RETURNS void
STRICT VOLATILE
LANGUAGE c
AS 'MODULE_PATHNAME', 'begin_wrapper';
CREATE FUNCTION cella.rehearse(op text, actor text, device bytea) RETURNS void
STRICT VOLATILE
LANGUAGE c
AS 'MODULE_PATHNAME', 'rehearse_wrapper';
CREATE FUNCTION cella.writing() RETURNS boolean
STRICT STABLE PARALLEL RESTRICTED
LANGUAGE c
AS 'MODULE_PATHNAME', 'writing_wrapper';

CREATE TABLE cella.enrols (
    op text PRIMARY KEY,
    owner text NOT NULL
);
CREATE FUNCTION cella.lets_enrol(op text) RETURNS void
LANGUAGE sql SET search_path = pg_catalog, pg_temp
BEGIN ATOMIC
  INSERT INTO cella.enrols (op, owner) VALUES (lets_enrol.op, split_part(lets_enrol.op, ':', 1))
  ON CONFLICT ON CONSTRAINT enrols_pkey DO NOTHING;
END;
REVOKE ALL ON cella.enrols FROM PUBLIC;
GRANT SELECT ON cella.enrols TO PUBLIC;
REVOKE EXECUTE ON FUNCTION cella.lets_enrol(text) FROM PUBLIC;
SELECT pg_catalog.pg_extension_config_dump('cella.enrols', '');
