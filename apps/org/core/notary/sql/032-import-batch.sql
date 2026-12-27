-- The notary at 0.21.0: an import's batch, appended in one go under its
-- import key (index.md, "Imports"). A database made before it is upgraded
-- in place. Only the app opens an import and appends its batch, as only
-- it begins and submits a write.
ALTER EXTENSION cella UPDATE;

REVOKE EXECUTE ON FUNCTION cella.begin_import(bytea, text, text[]), cella.submit_import(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.begin_import(bytea, text, text[]), cella.submit_import(jsonb) TO cella_app;
