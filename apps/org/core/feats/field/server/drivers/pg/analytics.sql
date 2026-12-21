-- Core field's analytical contract: each field's value on a record, its
-- newest fill's, a value cleared leaving no row, with the field's id,
-- name and type, the record's Ref, kind and id, the feat keeping it and
-- its circle now, and the value in the column of its type. A report joins
-- it to the record's own feat's views by `record`. It is read by each
-- row's feat (`as read by feat`): the port shows a value only where its
-- reader reads that feat's records in the row's circle, so a value reads
-- where its record does, never by the circle alone. The circle is the
-- record's now, as its feat's holder finds it (`field.circled`), never the
-- one kept with the value at its fill, so a record that moves circle takes
-- its values with it, and one its feat no longer holds shows none.
CREATE VIEW field.values AS
SELECT v.field, f.name, f.type, v.record AS ref, f.kind, substr(v.record, length(f.kind) + 2) AS record,
       p.owner AS feat, h.circle,
       CASE WHEN f.type = 'text' THEN v.value #>> '{}' END AS text,
       CASE WHEN f.type = 'number' THEN (v.value #>> '{}')::numeric END AS number,
       CASE WHEN f.type = 'money' THEN (v.value ->> 'amount')::bigint END AS amount,
       CASE WHEN f.type = 'money' THEN v.value ->> 'currency' END AS currency,
       CASE WHEN f.type = 'date' THEN (v.value #>> '{}')::date END AS day
FROM field.value v
JOIN field.field f ON f.id = v.field
JOIN cella.plug p ON p.socket = 'fields' AND p.kind = f.kind
CROSS JOIN LATERAL (SELECT field.circled(v.record) AS circle) h
WHERE v.value IS NOT NULL
  AND h.circle IS NOT NULL
  AND NOT EXISTS (SELECT FROM field.value n
                  WHERE n.field = v.field AND n.record = v.record AND (length(n.id), n.id) > (length(v.id), v.id));
COMMENT ON VIEW field.values IS 'audience: scoped by circle as read by feat';
COMMENT ON COLUMN field.values.amount IS 'money: currency';
