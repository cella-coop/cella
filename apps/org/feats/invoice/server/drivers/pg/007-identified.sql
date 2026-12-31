-- invoice:invoice:issue — the invoice issued names whom it bills and their
-- address, and its seller as `invoice.seller()` kept it, by the particulars
-- the build's jurisdiction data asks: in France its legal name, form, seat,
-- SIREN and registry, and its VAT number where a line carries VAT (VAT
-- directive 2006/112/EC, art. 226; code de commerce L441-9 and R123-237),
-- in the United States its legal name and seat, in Quebec its QST
-- registration number where a line carries the QST (Act respecting the
-- Québec sales tax, s. 201), each levy whose number the data names a
-- mention where a line carries it (`levied`); none of them blank,
-- holding nothing but white space. Each particular's words and their order
-- are the same whichever data asks it. An issued
-- invoice is corrected only by a void, so a missing mention is kept out
-- here or not at all; the refusal names each, and for the seller's the
-- value of the coop's particulars that marks it.
--
-- Its WHENs are invoice's rules, shared/models/rules.ts, compiled
-- by its driver, but the mentions, which it marks sqlOnly, and its THENs
-- their words, the mentions' with each it finds blank;
-- _tests/conformance.test.ts holds them equal.
CREATE FUNCTION invoice.identified(payload jsonb) RETURNS text
LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT CASE
    WHEN i.id IS NULL THEN 'no invoice ' || coalesce(x.id::text, 'none') || '. Name an invoice the coop holds.'
    WHEN cardinality(m.missing) > 0 THEN coalesce(i.id::text, 'none') || ' does not issue without ' || coalesce(array_to_string(m.missing, ', ')::text, 'none')
      || ': an issued invoice is corrected only by a void. Give it each before it is issued, the seller''s by particulars the assembly adopts.'
  END
  FROM (SELECT payload ->> 'invoice' AS id) x
  LEFT JOIN invoice.invoice i ON i.id = x.id
  CROSS JOIN (SELECT cella.jurisdiction_data('invoice') AS data) d
  LEFT JOIN LATERAL (
    SELECT array_remove(ARRAY[
      CASE WHEN coalesce(i.bill_to, '') !~ '\S' THEN 'the name it bills' END,
      CASE WHEN coalesce(i.bill_address, '') !~ '\S' THEN 'the address it bills' END
    ], NULL) || coalesce((
      SELECT array_agg(w.words || CASE WHEN d.data -> 'mentions' ? w.key THEN ''
                                       WHEN t.levy IS NOT NULL THEN ', as a line carries ' || upper(t.levy)
                                       ELSE ', as a line carries VAT' END ORDER BY w.n)
      FROM (VALUES
        (1, 'name', 'the seller''s legal name (particulars_legal_name)'),
        (2, 'form', 'the seller''s legal form (particulars_form)'),
        (3, 'seat', 'the seller''s seat (particulars_seat)'),
        (4, 'siren', 'the seller''s SIREN (particulars_siren)'),
        (5, 'rcs', 'the seller''s registry (particulars_rcs)'),
        (6, 'vat', 'the seller''s VAT number (particulars_vat)'),
        (7, 'qst', 'the seller''s QST number (particulars_qst)')
      ) AS w (n, key, words)
      LEFT JOIN LATERAL (
        SELECT min(s.levy) AS levy
        FROM invoice.stacked s
        WHERE s.invoice = i.id AND s.rate > 0 AND d.data -> 'levied' -> s.levy ? w.key
      ) t ON true
      WHERE coalesce(i.seller ->> w.key, '') !~ '\S'
        AND (d.data -> 'mentions' ? w.key
          OR d.data -> 'taxed' ? w.key AND EXISTS (SELECT FROM invoice.line l WHERE l.invoice = i.id AND l.vat_rate > 0)
          OR t.levy IS NOT NULL)
    ), '{}') AS missing
  ) m ON true;
END;

INSERT INTO cella.guard (op, fn, owner) VALUES
  ('invoice:invoice:issue', 'invoice.identified(jsonb)', 'invoice');
