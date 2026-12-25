-- How each action that writes the invoice feat's schema applies to the
-- state before it (architecture/commands.md, "Folds").

-- invoice:invoice:issue: the series' next number spent by the SQL its
-- handler runs, `invoice.spend`, which must make the invoice the entry
-- names; then the invoice and its lines as the entry keeps them, in the
-- currency the entry names, the coop's base where it names none, issued
-- on its day, each levy stacked on a line's VAT as the line keeps it
-- (`stacked`), the seller's mentions as they were kept, the sales tax a
-- rate service gave it where it was taxed at its destination, and the
-- name and address it bills as their commitments.
CREATE FUNCTION invoice.fold_issue(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  n bigint := (entry ->> 'n')::bigint;
  spent integer;
BEGIN
  spent := invoice.spend(p ->> 'series');
  IF invoice.number_id(p ->> 'series', spent) IS DISTINCT FROM p ->> 'invoice' THEN
    RAISE EXCEPTION 'invoice: entry % issues %, but % spends %', n, p ->> 'invoice', p ->> 'series',
      invoice.number_id(p ->> 'series', spent);
  END IF;
  INSERT INTO invoice.invoice (id, series, number, issued, due, bill_to, bill_address, seller, label, currency, net, vat, total)
  VALUES (p ->> 'invoice', p ->> 'series', spent, (p ->> 'issued')::date, (p ->> 'due')::date,
          cella.commits('invoice.invoice.bill_to', p ->> 'invoice', n, p -> 'bill_to'),
          cella.commits('invoice.invoice.bill_address', p ->> 'invoice', n, p -> 'bill_address'),
          p -> 'seller', p ->> 'label', coalesce(p ->> 'currency', cella.base()), cella.amount((p ->> 'net')::bigint), cella.amount((p ->> 'vat')::bigint),
          cella.amount((p ->> 'total')::bigint));
  INSERT INTO invoice.line (invoice, n, description, quantity, unit_price, amount, vat_rate)
  SELECT p ->> 'invoice', x.n, x.description, x.quantity, cella.amount(x.unit_price), cella.amount(x.amount), x.vat_rate
  FROM jsonb_to_recordset(p -> 'priced') AS x (n integer, description text, quantity numeric, unit_price bigint, amount bigint, vat_rate numeric);
  INSERT INTO invoice.stacked (invoice, n, levy, rate)
  SELECT p ->> 'invoice', x.n, s.levy, s.rate
  FROM jsonb_to_recordset(p -> 'priced') AS x (n integer, stacked jsonb)
  CROSS JOIN LATERAL jsonb_to_recordset(coalesce(x.stacked, '[]')) AS s (levy text, rate numeric);
  INSERT INTO invoice.rated (invoice, service, jurisdiction, code, rate, day)
  SELECT p ->> 'invoice', r.service, r.jurisdiction, r.code, r.rate, r.day
  FROM jsonb_to_record(p -> 'rated') AS r (service text, jurisdiction text, code text, rate numeric, day date)
  WHERE jsonb_typeof(p -> 'rated') = 'object';
END
$$;

-- invoice:invoice:send: the invoice sent on the day the entry names; one
-- sent already keeps its first day, and a voided one, which the entry
-- names unsent, stays unsent. The delivery its entry asks, where it asks
-- one, is asked in the invoice's circle, pending; a key asked before
-- keeps its row. A fold delivers nothing.
CREATE FUNCTION invoice.fold_send(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE invoice.invoice SET sent = (fold_send.entry -> 'payload' ->> 'sent')::date
  WHERE id = fold_send.entry -> 'payload' ->> 'invoice' AND sent IS NULL AND voided IS NULL
    AND fold_send.entry -> 'payload' ->> 'sent' IS NOT NULL;
  INSERT INTO invoice.delivery (circle, key, invoice, access, receiver, profile)
  SELECT i.circle, d.key, i.id, d.access, d."to", d.profile
  FROM invoice.invoice i
  CROSS JOIN LATERAL jsonb_to_record(fold_send.entry -> 'payload' -> 'delivering') AS d (key text, access text, "to" text, profile text)
  WHERE i.id = fold_send.entry -> 'payload' ->> 'invoice'
    AND jsonb_typeof(fold_send.entry -> 'payload' -> 'delivering') = 'object'
  ON CONFLICT (key) DO NOTHING;
END;

-- invoice:invoice:deliver: the receipt of the delivery under the key the
-- entry names, the moment it names to the second; one acknowledged
-- already keeps its first.
CREATE FUNCTION invoice.fold_deliver(entry jsonb) RETURNS void
LANGUAGE sql
BEGIN ATOMIC
  UPDATE invoice.delivery SET at = date_trunc('second', (fold_deliver.entry -> 'payload' ->> 'at')::timestamptz)
  WHERE key = fold_deliver.entry -> 'payload' ->> 'key' AND at IS NULL;
END;

-- invoice:invoice:payment: the payment under the id the entry names,
-- received on its day, with the receipt `cella.receipt()` gave its write,
-- as the entry keeps it. A payment that merged into one recorded before
-- adds nothing. Its amount is in the currency the entry names, the coop's
-- base where it names none, which must be its invoice's: an entry paying
-- in another is refused, naming it.
CREATE FUNCTION invoice.fold_payment(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
  owed char(3);
BEGIN
  IF coalesce((p ->> 'merged')::boolean, false) THEN
    RETURN;
  END IF;
  SELECT i.currency INTO owed FROM invoice.invoice i WHERE i.id = p ->> 'invoice';
  IF coalesce(p ->> 'currency', cella.base()) IS DISTINCT FROM owed THEN
    RAISE EXCEPTION 'invoice: entry % pays % in %, but it is owed in %', entry ->> 'n', p ->> 'invoice', coalesce(p ->> 'currency', cella.base()), owed;
  END IF;
  INSERT INTO invoice.payment (id, invoice, receipt, at, amount, method, reference) OVERRIDING SYSTEM VALUE
  VALUES ((p ->> 'payment')::bigint, p ->> 'invoice', (p ->> 'receipt')::bigint, (p ->> 'at')::date,
          cella.amount((p ->> 'amount')::bigint), p ->> 'method', p ->> 'reference');
END
$$;

-- invoice:invoice:void: the invoice voided on the day the entry names,
-- its reason as its commitment.
CREATE FUNCTION invoice.fold_void(entry jsonb) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  p jsonb := entry -> 'payload';
BEGIN
  UPDATE invoice.invoice
  SET voided = (p ->> 'voided')::date,
      reason = cella.commits('invoice.invoice.reason', p ->> 'invoice', (entry ->> 'n')::bigint, p -> 'reason')
  WHERE id = p ->> 'invoice';
END
$$;

SELECT cella.lets_fold('invoice:invoice:issue', 1, 'invoice.fold_issue(jsonb)', 'invoice');
SELECT cella.lets_fold('invoice:invoice:send', 1, 'invoice.fold_send(jsonb)', 'invoice');
SELECT cella.lets_fold('invoice:invoice:deliver', 1, 'invoice.fold_deliver(jsonb)', 'invoice');
SELECT cella.lets_fold('invoice:invoice:payment', 1, 'invoice.fold_payment(jsonb)', 'invoice');
SELECT cella.lets_fold('invoice:invoice:void', 1, 'invoice.fold_void(jsonb)', 'invoice');

-- The version of each domain event invoice's commands make, which the
-- notary stamps on each of their entries (architecture/record-changes.md, "Domain
-- events over time").
SELECT cella.lets_version('invoice:invoice:issue', 'issued', 2);
SELECT cella.lets_version('invoice:invoice:send', 'sent', 1);
SELECT cella.lets_version('invoice:invoice:void', 'voided', 1);
