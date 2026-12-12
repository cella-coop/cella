-- The notary at 0.15.0: a call is one entry, signed once, holding each
-- item and its outcome. A database made before it is upgraded in place.
-- Only the app opens or judges an item or settles a call, as only it submits: a
-- guard that called any of them would append from inside a write.
ALTER EXTENSION cella UPDATE;
REVOKE EXECUTE ON FUNCTION cella.item(integer), cella.judge(jsonb), cella.submit(text, jsonb, jsonb, text, jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cella.item(integer), cella.judge(jsonb), cella.submit(text, jsonb, jsonb, text, jsonb, boolean) TO cella_app;
