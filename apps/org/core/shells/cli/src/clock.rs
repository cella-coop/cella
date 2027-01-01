//! How long each suite of a `cella test` run took, and each e2e scenario,
//! said at the run's end, so a reading of where a gate's minutes go needs
//! no one to gather it from the log, and each file of the diff the gate ran
//! nothing for, as a health line after them (index.md, "Gates").

use std::sync::Mutex;
use std::time::Instant;

/// The widest a line of scenario times runs, past its label.
const WIDTH: usize = 96;

/// The times a run kept: each suite's, in the order it first ran, and each
/// scenario's, as its worker's child took it; and its health lines, each
/// file of the diff the gate ran nothing for, said after them.
#[derive(Default)]
pub struct Clock {
    suites: Mutex<Vec<(String, f64)>>,
    scenarios: Mutex<Vec<(String, f64)>>,
    health: Mutex<Vec<String>>,
}

impl Clock {
    /// Runs `f` as the suite `name`, keeping its time less what the suites
    /// it ran inside kept, as the cluster's start inside the first suite
    /// needing it, so no minute counts twice.
    pub fn time<T>(&self, name: &str, f: impl FnOnce() -> T) -> T {
        let before = self.kept();
        let start = Instant::now();
        let out = f();
        let inner = self.kept() - before;
        self.suite(name, (start.elapsed().as_secs_f64() - inner).max(0.0));
        out
    }

    /// Keeps `secs` for the suite `name`, added to what it kept before.
    pub fn suite(&self, name: &str, secs: f64) {
        let mut suites = lock(&self.suites);
        match suites.iter_mut().find(|(n, _)| n == name) {
            Some((_, kept)) => *kept += secs,
            None => suites.push((name.to_owned(), secs)),
        }
    }

    /// Keeps `secs` for the scenario `name`.
    pub fn scenario(&self, name: &str, secs: f64) {
        lock(&self.scenarios).push((name.to_owned(), secs));
    }

    /// Keeps a health line, `what` of `file`, said once at the run's end.
    pub fn health(&self, what: &str, file: &str) {
        let line = format!("{:<22} {file}", format!("health {what}"));
        let mut health = lock(&self.health);
        if !health.contains(&line) {
            health.push(line);
        }
    }

    fn kept(&self) -> f64 {
        lock(&self.suites).iter().map(|(_, s)| s).sum()
    }

    /// What the run says of its times, given its whole: a line for each
    /// suite in the order it ran, its minutes, then the run's, then each
    /// scenario's minutes, longest first, wrapped under one label.
    pub fn lines(&self, whole: f64) -> Vec<String> {
        let suites = lock(&self.suites);
        if suites.is_empty() {
            return Vec::new();
        }
        let mut lines: Vec<String> = suites
            .iter()
            .map(|(name, secs)| format!("{:<22} {:>5.1} min", format!("time {name}"), secs / 60.0))
            .collect();
        lines.push(format!("{:<22} {:>5.1} min in all", "time", whole / 60.0));
        let mut scenarios = lock(&self.scenarios).clone();
        if scenarios.is_empty() {
            return lines;
        }
        scenarios.sort_by(|(a, x), (b, y)| y.total_cmp(x).then_with(|| a.cmp(b)));
        let own: f64 = scenarios.iter().map(|(_, s)| s).sum();
        lines.push(format!(
            "{:<22} {} scenarios, {:.1} min of their own, longest first",
            "time scenarios",
            scenarios.len(),
            own / 60.0
        ));
        let mut line = String::new();
        for (name, secs) in &scenarios {
            let said = format!("{name} {:.1}", secs / 60.0);
            if !line.is_empty() && line.len() + said.len() + 2 > WIDTH {
                lines.push(format!("{:<22} {line},", ""));
                line.clear();
            }
            if !line.is_empty() {
                line.push_str(", ");
            }
            line.push_str(&said);
        }
        lines.push(format!("{:<22} {line}", ""));
        lines
    }

    /// What the run says at its end: its [`lines`](Self::lines), then its
    /// health lines in the order it kept them.
    pub fn said(&self, whole: f64) -> Vec<String> {
        let mut lines = self.lines(whole);
        lines.extend(lock(&self.health).iter().cloned());
        lines
    }

    /// Prints [`said`](Self::said).
    pub fn say(&self, whole: f64) {
        for line in self.said(whole) {
            println!("{line}");
        }
    }
}

/// A lock's value, though a thread that held it panicked.
fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    use super::Clock;

    #[test]
    fn a_suite_keeps_its_time_less_the_suites_inside_it() {
        let clock = Clock::default();
        clock.time("cli", || {
            clock.suite("cluster", 60.0);
            std::thread::sleep(std::time::Duration::from_millis(20));
        });
        clock.time("cluster", || ());
        let lines = clock.lines(120.0);
        assert_eq!(lines[0], format!("{:<22} {:>5.1} min", "time cluster", 1.0));
        assert_eq!(lines[1], format!("{:<22} {:>5.1} min", "time cli", 0.0));
        assert_eq!(
            lines.len(),
            3,
            "one line a suite, then the whole: {lines:?}"
        );
        assert!(lines[2].ends_with("2.0 min in all"), "{lines:?}");
    }

    #[test]
    fn the_scenarios_are_said_longest_first_and_wrapped() {
        let clock = Clock::default();
        clock.suite("e2e", 600.0);
        for (i, secs) in (0..40).map(|i| (i, f64::from(i) * 6.0)) {
            clock.scenario(&format!("scenario-{i}"), secs);
        }
        let lines = clock.lines(600.0);
        assert_eq!(lines[0], format!("{:<22} {:>5.1} min", "time e2e", 10.0));
        assert!(lines[2].starts_with("time scenarios         40 scenarios, 78.0 min"));
        assert!(
            lines[3]
                .trim_start()
                .starts_with("scenario-39 3.9, scenario-38 3.8")
        );
        assert!(lines.len() > 4, "forty scenarios wrap: {lines:?}");
        assert!(
            lines
                .iter()
                .skip(3)
                .all(|l| l.len() <= 22 + 1 + super::WIDTH + 1)
        );
        assert!(lines.last().is_some_and(|l| l.ends_with("scenario-0 0.0")));
    }

    #[test]
    fn a_run_timing_nothing_says_nothing() {
        assert!(Clock::default().lines(1.0).is_empty());
    }

    /// A health line is said after the times, once for each file, and
    /// said though no suite ran.
    #[test]
    fn the_health_lines_close_the_run() {
        let clock = Clock::default();
        clock.health("gap", "corpus.toml");
        clock.health("inert", "LICENSE");
        clock.health("gap", "corpus.toml");
        assert_eq!(
            clock.said(1.0),
            [
                format!("{:<22} corpus.toml", "health gap"),
                format!("{:<22} LICENSE", "health inert"),
            ]
        );
        clock.suite("e2e", 60.0);
        let said = clock.said(60.0);
        assert_eq!(said.len(), 4, "{said:?}");
        assert!(said[0].starts_with("time e2e"), "{said:?}");
        assert!(said[3].starts_with("health inert"), "{said:?}");
    }
}
