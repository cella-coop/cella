-- The notary at 0.22.0: the scope's own write, the one kind no person
-- signs (index.md, "The scope's own action"). A database made before it
-- is upgraded in place. Only the app opens the scope's write, as only it
-- begins and submits a write; a slice lists the ops the scope signs from
-- its migration, by `cella.lets_scope_act`, a superuser's.
ALTER EXTENSION cella UPDATE;

REVOKE EXECUTE ON FUNCTION cella.begin_as_scope(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.begin_as_scope(text, jsonb) TO cella_app;
