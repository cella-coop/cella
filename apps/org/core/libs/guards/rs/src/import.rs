//! An imported entry's provenance: what the importer claims of a record
//! from before cella, field by field, which the log keeps and never
//! witnesses. Its payload carries it under `provenance`:
//!
//! ```json
//! {"provenance": {"at": "Members, row 14", "fields": {
//!   "name": {"author": {"known": "lea"}, "date": {"known": "2021-09-14"}},
//!   "*": {"author": "unknown", "date": {"inferred": "2023-04-02", "from": "the file's modified date"}}}}}
//! ```
//!
//! Each field of the payload is named, or covered by `*`, every other
//! field's; each names its claimed author and its original date, each
//! `"unknown"`, `{"known": value}` or `{"inferred": value, "from": what it
//! was inferred from}`. A date is `YYYY-MM-DD`; an author is text or a
//! personal value's marker, so a name from a spreadsheet stays out of the
//! log. `at`, where it is given, says where in its source the record was.
//! The notary names the batch under `import`, which no payload carries,
//! with the entry's effective date, `effective`.
//!
//! The rows an entry writes it carries under `writes`, each table's by
//! its name with every column of each row, which the notary binds to what
//! the batch's transaction wrote ([`writes`]). They are what the entry
//! puts in, not a field of the record, so its provenance names none of
//! them.

use crate::log::check_date;
use crate::{Error, Result};
use serde_json::{Map, Value};

/// Where a payload carries its provenance.
pub const PROVENANCE: &str = "provenance";
/// Where the notary names an imported entry's batch, `{id, source, effective}`.
pub const IMPORT: &str = "import";
/// The claim of what the importer does not know.
pub const UNKNOWN: &str = "unknown";
/// The provenance of every field it does not name.
pub const EVERY: &str = "*";
/// Where a payload carries the rows it writes.
pub const WRITES: &str = "writes";

fn bad(why: impl Into<String>) -> Error {
    Error::Provenance(why.into())
}

/// Checks an imported payload's shape: an object that carries its
/// provenance, naming each of its fields' author and date, and leaves
/// `import` to the notary.
pub fn provenance(payload: &Value) -> Result<()> {
    let fields = payload
        .as_object()
        .ok_or_else(|| bad("belongs to a payload that is an object"))?;
    if fields.contains_key(IMPORT) {
        return Err(bad(format!(
            "leaves {IMPORT} to the notary, which names the batch there"
        )));
    }
    let p = fields
        .get(PROVENANCE)
        .and_then(Value::as_object)
        .ok_or_else(|| {
            bad(format!(
                "is an object under {PROVENANCE}, naming each field's author and date"
            ))
        })?;
    if let Some(k) = p.keys().find(|k| *k != "at" && *k != "fields") {
        return Err(bad(format!("holds at and fields, not {k}")));
    }
    if p.get("at").is_some_and(|at| !text(at)) {
        return Err(bad(
            "says where in its source the record was as text, the sheet or the row",
        ));
    }
    let claims = p
        .get("fields")
        .and_then(Value::as_object)
        .ok_or_else(|| bad("names its fields, each field's author and date"))?;
    for (name, claim) in claims {
        if name != EVERY && (name == PROVENANCE || name == WRITES || !fields.contains_key(name)) {
            return Err(bad(format!(
                "names {name}, which the payload does not hold"
            )));
        }
        field(name, claim)?;
    }
    let unsaid = fields.keys().find(|f| {
        *f != PROVENANCE && *f != WRITES && !claims.contains_key(EVERY) && !claims.contains_key(*f)
    });
    match unsaid {
        Some(f) => Err(bad(format!(
            "says nothing of {f}: name each field's author and date, {UNKNOWN} where not known, or every other field's under {EVERY}"
        ))),
        None => Ok(()),
    }
}

/// The rows an imported payload carries under `writes`, each table's
/// `{"table": "<schema>.<table>", "rows": [{<column>: <value>, …}]}`, in
/// the order it carries them: each row's table and its columns, a
/// personal value's marker read as the value it marks, since the table
/// holds the value and the log its commitment. None for a payload that
/// writes no row.
pub fn writes(payload: &Value) -> Result<Vec<(String, Map<String, Value>)>> {
    let shape = || {
        Error::Writes(format!(
            "are a list under {WRITES}, each table's {{table, rows}}, its name <schema>.<table> and each row an object of its columns"
        ))
    };
    let Some(tables) = payload.get(WRITES) else {
        return Ok(Vec::new());
    };
    let mut rows = Vec::new();
    for t in tables.as_array().ok_or_else(shape)? {
        let table = t
            .get("table")
            .and_then(Value::as_str)
            .filter(|n| {
                let parts: Vec<&str> = n.split('.').collect();
                parts.len() == 2 && parts.iter().all(|p| !p.is_empty())
            })
            .ok_or_else(shape)?;
        for row in t.get("rows").and_then(Value::as_array).ok_or_else(shape)? {
            let read = row
                .as_object()
                .ok_or_else(shape)?
                .iter()
                .map(|(k, v)| (k.clone(), marked(v).unwrap_or(v).clone()))
                .collect();
            rows.push((table.to_string(), read));
        }
    }
    Ok(rows)
}

/// The value a personal value's marker marks, `{"$personal": {…, "value"}}`.
fn marked(v: &Value) -> Option<&Value> {
    v.as_object()
        .filter(|o| o.len() == 1)?
        .get("$personal")?
        .get("value")
}

/// Whether import `id`'s transaction may still change a row of `table`:
/// not once its batch is `appended`, in a slice the batch writes or any
/// other, since the batch was bound to the state the transaction held
/// then, so what commits is what its entries sign.
pub fn sealed(id: i64, table: &str, appended: bool) -> Result<()> {
    if appended {
        return Err(Error::Appended(format!(
            "import {id}'s batch is appended, so its transaction writes nothing more: {table} changed after it, which no entry of the batch signs"
        )));
    }
    Ok(())
}

/// An imported entry's effective date, from a payload `provenance` has
/// checked, imported on `today`: the earliest date its fields claim as
/// known, or, where none is known, the earliest they infer, or, where
/// they claim neither, `today`. A claimed date after `today` is refused:
/// a record from before cella is from before its import.
pub fn effective(payload: &Value, today: &str) -> Result<String> {
    let claims = payload
        .pointer("/provenance/fields")
        .and_then(Value::as_object)
        .ok_or_else(|| bad("names its fields, each field's author and date"))?;
    let (mut known, mut inferred): (Option<&str>, Option<&str>) = (None, None);
    for (name, claim) in claims {
        let date = claim.get("date");
        let (kind, d) = match date.and_then(|d| d.get("known")) {
            Some(d) => (&mut known, d),
            None => match date.and_then(|d| d.get("inferred")) {
                Some(d) => (&mut inferred, d),
                None => continue,
            },
        };
        let d = d.as_str().unwrap_or_default();
        if d > today {
            return Err(bad(format!(
                "of {name}: its date {d} is after the day it is imported, {today}"
            )));
        }
        if kind.is_none_or(|k| d < k) {
            *kind = Some(d);
        }
    }
    Ok(known.or(inferred).unwrap_or(today).to_string())
}

fn text(v: &Value) -> bool {
    v.as_str()
        .is_some_and(|s| !s.trim().is_empty() && !s.chars().any(char::is_control))
}

fn field(name: &str, v: &Value) -> Result<()> {
    let o = v
        .as_object()
        .ok_or_else(|| bad(format!("of {name} names its author and its date")))?;
    if let Some(k) = o.keys().find(|k| *k != "author" && *k != "date") {
        return Err(bad(format!(
            "of {name} names its author and its date, not {k}"
        )));
    }
    for k in ["author", "date"] {
        let c = o.get(k).ok_or_else(|| {
            bad(format!(
                "of {name} names its {k}, {UNKNOWN} where not known"
            ))
        })?;
        claim(name, k, c)?;
    }
    Ok(())
}

fn claim(name: &str, k: &str, c: &Value) -> Result<()> {
    if c.as_str() == Some(UNKNOWN) {
        return Ok(());
    }
    let shape = || {
        bad(format!(
            "of {name}: its {k} is \"{UNKNOWN}\", {{\"known\": …}} or {{\"inferred\": …, \"from\": what it was inferred from}}"
        ))
    };
    let o = c.as_object().ok_or_else(shape)?;
    let value = match (o.get("known"), o.get("inferred")) {
        (Some(v), None) if o.len() == 1 => v,
        (None, Some(v)) if o.len() == 2 && o.get("from").is_some_and(text) => v,
        _ => return Err(shape()),
    };
    if k == "date" {
        let d = value
            .as_str()
            .ok_or_else(|| bad(format!("of {name}: a date is YYYY-MM-DD")))?;
        return check_date(d).map_err(|_| bad(format!("of {name}: a date is YYYY-MM-DD, not {d}")));
    }
    if text(value) || personal(value) {
        Ok(())
    } else {
        Err(bad(format!(
            "of {name}: an author is text, or a personal value's marker"
        )))
    }
}

fn personal(v: &Value) -> bool {
    v.as_object()
        .is_some_and(|o: &Map<String, Value>| o.len() == 1 && o.contains_key("$personal"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn of(fields: Value) -> Value {
        json!({ "id": "c-1", "name": "Léa", "provenance": { "at": "Members, row 14", "fields": fields } })
    }

    fn refused(payload: &Value, why: &str) {
        let e = provenance(payload).expect_err("a refusal").to_string();
        assert!(e.contains(why), "refused for another reason: {e}");
    }

    #[test]
    fn nothing_changes_once_a_batch_is_appended() {
        assert!(sealed(4, "t.thing", false).is_ok());
        let e = sealed(4, "t.thing", true)
            .expect_err("a refusal")
            .to_string();
        assert!(
            e.contains("import 4's batch is appended") && e.contains("t.thing changed after it"),
            "{e}"
        );
    }

    #[test]
    fn each_field_names_its_author_and_date_known_inferred_or_unknown() {
        let p = of(json!({
            "name": { "author": { "known": "lea" }, "date": { "known": "2021-09-14" } },
            "*": { "author": "unknown", "date": { "inferred": "2023-04-02", "from": "the file's modified date" } },
        }));
        assert!(provenance(&p).is_ok());
        let both = of(json!({
            "id": { "author": "unknown", "date": "unknown" },
            "name": { "author": { "known": { "$personal": { "field": "f", "subject": "s", "value": "Léa" } } }, "date": "unknown" },
        }));
        assert!(provenance(&both).is_ok());
    }

    #[test]
    fn a_field_left_unsaid_is_refused_never_taken_as_the_importer_s() {
        refused(
            &of(json!({ "name": { "author": "unknown", "date": "unknown" } })),
            "says nothing of id",
        );
        refused(
            &of(
                json!({ "name": { "author": "unknown" }, "*": { "author": "unknown", "date": "unknown" } }),
            ),
            "of name names its date, unknown where not known",
        );
        refused(&json!({ "id": "c-1" }), "is an object under provenance");
    }

    #[test]
    fn a_claim_is_strict() {
        let every = |claim: Value| of(json!({ "*": { "author": "unknown", "date": claim } }));
        refused(
            &every(json!({ "inferred": "2023-04-02" })),
            "its date is \"unknown\"",
        );
        refused(
            &every(json!({ "known": "2023-04-02", "from": "x" })),
            "its date is \"unknown\"",
        );
        refused(&every(json!("known")), "its date is \"unknown\"");
        refused(
            &every(json!({ "known": "April 2023" })),
            "a date is YYYY-MM-DD, not April 2023",
        );
        refused(
            &of(json!({ "*": { "author": { "known": "" }, "date": "unknown" } })),
            "an author is text",
        );
        refused(
            &of(json!({ "*": { "author": "unknown", "date": "unknown", "by": "x" } })),
            "not by",
        );
    }

    #[test]
    fn its_effective_date_is_the_earliest_known_then_the_earliest_inferred_then_its_import_s() {
        let today = "2026-11-28";
        let day = |p: Value| effective(&p, today).expect("an effective date");
        let inferred = json!({ "inferred": "2020-01-01", "from": "the file's created date" });
        assert_eq!(
            day(of(json!({
                "name": { "author": "unknown", "date": { "known": "2022-03-01" } },
                "id": { "author": "unknown", "date": { "known": "2021-09-14" } },
                "*": { "author": "unknown", "date": inferred },
            }))),
            "2021-09-14",
            "a known date wins over an earlier inferred one"
        );
        assert_eq!(
            day(of(json!({
                "name": { "author": "unknown", "date": inferred },
                "*": { "author": "unknown", "date": { "inferred": "2023-04-02", "from": "the file's modified date" } },
            }))),
            "2020-01-01"
        );
        assert_eq!(
            day(of(
                json!({ "*": { "author": { "known": "lea" }, "date": "unknown" } })
            )),
            today
        );
        let e = effective(
            &of(json!({ "*": { "author": "unknown", "date": { "known": "2027-01-02" } } })),
            today,
        )
        .expect_err("a date after the import");
        assert!(
            e.to_string()
                .contains("its date 2027-01-02 is after the day it is imported, 2026-11-28"),
            "refused for another reason: {e}"
        );
    }

    #[test]
    fn it_names_only_fields_the_payload_holds_and_leaves_import_to_the_notary() {
        refused(
            &of(
                json!({ "*": { "author": "unknown", "date": "unknown" }, "email": { "author": "unknown", "date": "unknown" } }),
            ),
            "names email, which the payload does not hold",
        );
        let mut p = of(json!({ "*": { "author": "unknown", "date": "unknown" } }));
        p["import"] = json!({ "id": 1 });
        refused(&p, "leaves import to the notary");
        p = of(json!({ "*": { "author": "unknown", "date": "unknown" } }));
        p["provenance"]["at"] = json!(" ");
        refused(&p, "says where in its source");
        p["provenance"] = json!({ "fields": {}, "rows": 3 });
        refused(&p, "holds at and fields, not rows");
    }

    #[test]
    fn its_rows_are_carried_under_writes_each_table_s_and_named_by_no_provenance() {
        let mut p = of(
            json!({ "name": { "author": "unknown", "date": "unknown" }, "id": { "author": "unknown", "date": "unknown" } }),
        );
        p["writes"] = json!([{ "table": "person.person", "rows": [
            { "id": "c-1", "email": { "$personal": { "field": "person.person.email", "subject": "c-1", "value": "lea@example.org" } } },
        ] }]);
        provenance(&p).expect("writes are no field of the record");
        let rows = writes(&p).expect("its rows");
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].0, "person.person");
        assert_eq!(
            Value::Object(rows[0].1.clone()),
            json!({ "id": "c-1", "email": "lea@example.org" })
        );
        assert!(writes(&of(json!({}))).expect("none").is_empty());
        for bad in [
            json!({}),
            json!([{ "table": "thing", "rows": [] }]),
            json!([{ "table": "t.thing", "rows": [3] }]),
        ] {
            p["writes"] = bad;
            let e = writes(&p).expect_err("a refusal").to_string();
            assert!(e.contains("are a list under writes"), "{e}");
        }
        let mut named = of(
            json!({ "*": { "author": "unknown", "date": "unknown" }, "writes": { "author": "unknown", "date": "unknown" } }),
        );
        named["writes"] = json!([]);
        refused(&named, "names writes, which the payload does not hold");
    }
}
