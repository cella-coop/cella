-- report:report:save judges its power over the report's own circle,
-- read from the report as its save leaves it by `report.owning`, the
-- body's save's, never over a circle its payload names: core's guard
-- on the power reads it (`circle_person.register_owning`), so a save
-- of a report that exists naming another circle is refused where the
-- actor holds no power over the report's.
SELECT circle_person.register_owning('report:report:save', 'report.owning(jsonb)', 'report');
