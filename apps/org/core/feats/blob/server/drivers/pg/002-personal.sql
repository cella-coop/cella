-- What of a blob is personal data: the name and the bytes of each
-- personal class's part, under that class and the subject the blob
-- concerns. A receipt is a supporting voucher, kept ten years (Code de
-- commerce, art. L123-22); an employment record, such as a contract, is
-- payroll, kept five (Code du travail, art. L3243-4); a member's record
-- is their profile's, erased when asked. Redacting the bytes empties the
-- hash generated from them. The coop's own blobs hold none.
INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES
  ('blob', 'receipt', 'name', 'expense-receipt', 'subject', 'blob'),
  ('blob', 'receipt', 'bytes', 'expense-receipt', 'subject', 'blob'),
  ('blob', 'contract', 'name', 'payroll', 'subject', 'blob'),
  ('blob', 'contract', 'bytes', 'payroll', 'subject', 'blob'),
  ('blob', 'record', 'name', 'profile', 'subject', 'blob'),
  ('blob', 'record', 'bytes', 'profile', 'subject', 'blob');

COMMENT ON COLUMN blob.blob.name IS 'not personal: the coop''s own blobs'' names; each personal class''s part, blob.receipt, blob.contract and blob.record, registers its own';
