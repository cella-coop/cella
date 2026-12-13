-- Starting a document is editing: it needs edit-document, which the
-- membership feat's guard checks the actor holds.
INSERT INTO cella.power (op, power, amount, owner) VALUES
  ('document:document:create', 'edit-document', NULL, 'document');

-- The app role starts documents and restates a draft's embeds on its
-- row; it never renames or removes one.
GRANT INSERT, UPDATE (embeds) ON document.document TO cella_app;
