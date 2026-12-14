-- A worker's employment records, such as their signed contract and its
-- amendments, are attachments on the worker, core blob's: each a blob of
-- class payroll about the worker, tied to `workers/<address>` in the
-- worker's circle (blob's index.md, "Attachments socket"). Employment
-- plugs the socket for its workers, naming hire-worker, its own power:
-- whoever hires keeps a worker's records, by blob's own command.

-- A worker's owning circle and the person their record concerns,
-- themselves, or null for an address the coop employs under no contract.
CREATE FUNCTION employment.holding(id text) RETURNS jsonb
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT jsonb_build_object('circle', w.circle, 'subject', w.address)
  FROM employment.worker w
  WHERE w.address = holding.id;
END;

SELECT blob.lets_attach('workers', 'hire-worker', 'payroll', 'employment.holding(text)', 'employment');
