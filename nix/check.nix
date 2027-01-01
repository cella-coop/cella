# The module's check, booting nothing: services.cella evaluated on three
# hosts, an org's scope, a shared demo's and a demo serving each visitor
# a copy of its own, and what each host's configuration holds read from
# it: its units and their order, the visiting front's limits, the rules
# by which Postgres lets each role in, and the nightly backup of every
# scope that is no demo; and the dump each system's etc links to, built
# and found executable in the store. What a running scope does, its sign-in, its
# writes, a backup restored, a visitor's copy, is the e2e scenarios'
# over a local cluster (`cella test e2e front`, `restore`, `demo`) and,
# on a host, `cella smoke` ([releases](../_corpus/doc/operations.md#releases)).
{ self, pkgs }:
let
  inherit (pkgs) lib;
  host = scopes: extra: (pkgs.nixos {
    imports = [ self.nixosModules.cella extra ];
    boot.isContainer = true;
    system.stateVersion = "25.11";
    services.cella = {
      enable = true;
      keyFile = "/var/lib/cella-keys/notary.key";
      vaultKeyFile = "/var/lib/cella-keys/vault.key";
      inherit scopes;
    };
  }).config;

  scope = host { scope = { port = 3000; analyticsPort = 54343; timezone = "Europe/Paris"; }; } {
    services.caddy = { enable = true; virtualHosts."scope.example.coop".serverAliases = [ "www.scope.example.coop" ]; };
    networking.interfaces.eth0 = {
      ipv4.addresses = [{ address = "203.0.113.7"; prefixLength = 24; }];
      ipv6.addresses = [{ address = "2001:db8::7"; prefixLength = 64; }];
    };
  };
  demo = host { demo = { port = 3000; analyticsPort = 54343; demo = { enable = true; shared = true; }; }; } { };
  visitors = host {
    demo = {
      port = 3000;
      analyticsPort = 54343;
      demo = { enable = true; visitors = 2; memory = 512; perAddress = 1; idle = 90; lifetime = 150; };
    };
  } { };

  # What a value says, its store paths' builds not needed to compare it.
  plain = v: builtins.unsafeDiscardStringContext (toString v);
  has = text: part: lib.hasInfix part (plain text);
  unit = config: name: config.systemd.services.${name} or null;
  units = config: names: map (n: { ok = unit config n != null; says = "no unit ${n}"; }) names;
  holds = config: map (a: { ok = a.assertion; says = "a failed assertion: ${a.message}"; }) config.assertions;

  front = visitors.systemd.services.cella-demo;
  # Postgres's rules, in order, each its fields; the first that matches a
  # connection decides it, so the front's and the copies' must come before
  # any rule that may match other users (`all`, a group's `+`, a file's
  # `@`, a regex's `/`, or one of the protected roles' own names, alone or
  # in a list), which would decide first. Parameterised on its text and on
  # the rules it protects so a fixture can be checked the same way as the
  # visiting host's real ones.
  parseRules = text: map (l: lib.filter (f: lib.isString f && f != "") (builtins.split "[[:space:]]+" l))
    (lib.filter (l: builtins.match "[[:space:]]*(#.*)?" l == null) (lib.splitString "\n" text));
  user = rule: lib.elemAt (lib.splitString " " rule) 2;
  # The literal role names the given rules name, never a wildcard or a
  # regex of its own: what a wide rule naming one by name would shadow.
  protected = mine: lib.unique (lib.filter (u: builtins.match "(all|[+@/].*)" u == null) (map user mine));
  atIn = rules: rule: lib.lists.findFirstIndex (r: lib.concatStringsSep " " r == rule) null rules;
  # A rule outside the given ones that may match another user: a wildcard,
  # a group, a file, a regex, or one of the protected roles' own names,
  # alone or in a list.
  wideIn = mine: r: lib.length r > 2 && !(lib.elem (lib.concatStringsSep " " r) mine)
    && lib.any (u: builtins.match "(all|[+@/].*)" u != null || lib.elem u (protected mine)) (map (u: lib.removePrefix "\"" (lib.removeSuffix "\"" u)) (lib.splitString "," (lib.elemAt r 2)));
  everyoneIn = rules: mine: lib.lists.findFirstIndex (wideIn mine) (lib.length rules) rules;
  firstIn = rules: mine: rule: atIn rules rule != null && atIn rules rule < everyoneIn rules mine;
  # And among themselves in the order given, each allow before its reject.
  orderedIn = rules: mine: lib.all (firstIn rules mine) mine
    && lib.all (i: atIn rules (lib.elemAt mine i) < atIn rules (lib.elemAt mine (i + 1))) (lib.range 0 (lib.length mine - 2));

  rules = parseRules (plain visitors.services.postgresql.authentication);
  ordered = orderedIn rules;
  backup = scope.systemd.services.cella-backup;

  # The front's and the copies' own rules, protected from a wider or a
  # later rule deciding first.
  mine = [
    "local postgres demo_front peer map=cellavisitors"
    "local all demo_front reject"
    "host all demo_front all reject"
    "local sameuser /^demo_v_[0-9a-f]{16}$ scram-sha-256"
    "local all /^demo_v_[0-9a-f]{16}$ reject"
    "host all /^demo_v_[0-9a-f]{16}$ all reject"
  ];
  # Fixtures: an earlier rule naming `demo_front` by its own literal name,
  # alone or in a list, shadows it as surely as a wildcard would, and
  # `ordered` must say so.
  shadowedByLiteral = orderedIn (parseRules ''
    local postgres demo_front peer map=cellavisitors
    local all demo_front trust
    local all demo_front reject
    host all demo_front all reject
    local sameuser /^demo_v_[0-9a-f]{16}$ scram-sha-256
    local all /^demo_v_[0-9a-f]{16}$ reject
    host all /^demo_v_[0-9a-f]{16}$ all reject
  '') mine;
  shadowedByList = orderedIn (parseRules ''
    local postgres demo_front peer map=cellavisitors
    local all other_role,demo_front trust
    local all demo_front reject
    host all demo_front all reject
    local sameuser /^demo_v_[0-9a-f]{16}$ scram-sha-256
    local all /^demo_v_[0-9a-f]{16}$ reject
    host all /^demo_v_[0-9a-f]{16}$ all reject
  '') mine;
  shadowedByQuoted = orderedIn (parseRules ''
    local postgres demo_front peer map=cellavisitors
    local all "demo_front" trust
    local all demo_front reject
    host all demo_front all reject
    local sameuser /^demo_v_[0-9a-f]{16}$ scram-sha-256
    local all /^demo_v_[0-9a-f]{16}$ reject
    host all /^demo_v_[0-9a-f]{16}$ all reject
  '') mine;

  facts = holds scope ++ holds demo ++ holds visitors
    ++ units scope [ "cella-scope-setup" "cella-scope-analytics" "cella-scope" "cella-backup" ]
    ++ units demo [ "cella-demo-setup" "cella-demo-analytics" "cella-demo" "cella-demo-reset" ]
    ++ units visitors [ "cella-demo-setup" "cella-demo" ]
    ++ [
      { ok = scope.systemd.timers ? cella-backup; says = "a scope's host keeps no nightly backup timer"; }
      { ok = !(demo.systemd.services ? cella-backup) && !(visitors.systemd.services ? cella-backup); says = "a demo is backed up"; }
      { ok = has backup.script "backup /var/backup/cella/scope/" && has backup.script "--url postgresql://postgres@/scope?host=/run/postgresql"; says = "the nightly backup does not run `cella backup` of the scope into its own directory"; }
      { ok = lib.elem "cella-scope-analytics.service" scope.systemd.services.cella-scope.after; says = "the scope's server starts before its analytics shell"; }
      { ok = scope.systemd.services.cella-scope.environment.PGUSER == "cella_app" && !(scope.systemd.services.cella-scope.environment ? CELLA_DEMO); says = "a scope's server is not `cella_app`, or is a demo"; }
      { ok = demo.systemd.services.cella-demo.environment.CELLA_DEMO or null == "1"; says = "a shared demo's server is no demo"; }
      { ok = has scope.systemd.services.cella-scope-setup.script "cella.timezone = 'Europe/Paris'"; says = "the scope's database is not set to its timezone"; }
      { ok = has demo.systemd.services.cella-demo-setup.script "demo template --url postgresql://postgres@/demo_template" && has demo.systemd.services.cella-demo-setup.script "demo copy demo"; says = "a shared demo's setup builds no template, or copies none"; }
      { ok = !(visitors.systemd.services ? cella-demo-analytics); says = "a visiting demo runs an analytics shell"; }
      { ok = lib.all (has visitors.systemd.services.cella-demo-setup.script) [ "demo template --url postgresql://postgres@/demo_template" "demo template --unfounded --url postgresql://postgres@/demo_unfounded" ] && !(has demo.systemd.services.cella-demo-setup.script "--unfounded"); says = "a visiting demo's setup does not build both its templates, Lanterne's and the unfounded one, or a shared demo's builds an unfounded one"; }
      { ok = front.serviceConfig.User == "cella-visitors" && front.environment.PGUSER == "demo_front" && front.environment.PGDATABASE == "postgres"; says = "the front is not `cella-visitors` logging in as `demo_front` to `postgres`"; }
      { ok = front.serviceConfig.CapabilityBoundingSet == "" && front.serviceConfig.AmbientCapabilities == ""; says = "the front holds a capability"; }
      { ok = front.serviceConfig.IPAddressDeny == "any" && front.serviceConfig.IPAddressAllow == "localhost"; says = "the front reaches an address beyond localhost"; }
      { ok = front.serviceConfig.MemoryMax == "1408M"; says = "the front's memory is not its two copies' 512 MiB and 384 MiB besides: ${plain front.serviceConfig.MemoryMax}"; }
      { ok = front.serviceConfig.NoNewPrivileges && front.serviceConfig.ProtectSystem == "strict" && front.serviceConfig.KillMode == "mixed"; says = "the front is not hardened, or ends its copies' servers itself"; }
      { ok = lib.all (has front.serviceConfig.ExecStart) [ "demo serve --template demo_template --unfounded demo_unfounded" "--cap 2" "--per-address 1" "--idle 90" "--lifetime 150" "--memory 512" "--trust-proxy" "--sockets /run/cella-demo" ]; says = "the front is not started with the scope's limits: ${plain front.serviceConfig.ExecStart}"; }
      { ok = has visitors.systemd.services.cella-demo-setup.script ''ALTER ROLE "demo_front" LOGIN CREATEDB CREATEROLE NOSUPERUSER NOBYPASSRLS''; says = "the front's role may be a superuser, or make no database"; }
      { ok = ordered mine; says = "Postgres lets the front past `postgres`, or a copy's role past its own database, or either in over TCP, or a rule for every user, or a reject before its allow, decides first"; }
      { ok = !shadowedByLiteral; says = "an earlier rule naming `demo_front` by its own literal name is not caught as shadowing it"; }
      { ok = !shadowedByList; says = "an earlier rule naming `demo_front` in a list of users is not caught as shadowing it"; }
      { ok = !shadowedByQuoted; says = "an earlier rule naming `demo_front` in quotes is not caught as shadowing it"; }
      { ok = has visitors.services.postgresql.identMap "cellavisitors cella-visitors demo_front"; says = "the front's user does not map to its role"; }
      { ok = scope.systemd.services.cella-scope.environment.CELLA_RELEASE == scope.services.cella.release && front.environment.CELLA_RELEASE == visitors.services.cella.release && scope.environment.etc."cella/release".text == "${scope.services.cella.release}\n"; says = "a server or a front says no release, or the system's /etc/cella/release differs"; }
      { ok = scope.environment.etc."cella/names".text == "scope.example.coop\nwww.scope.example.coop\n" && demo.environment.etc."cella/names".text == ""; says = "the system's /etc/cella/names is not each name its Caddy serves, or names one where Caddy is off"; }
      { ok = scope.environment.etc."cella/addresses".text == "203.0.113.7\n2001:db8::7\n" && demo.environment.etc."cella/addresses".text == ""; says = "the system's /etc/cella/addresses is not each address it gives its interfaces statically, without its prefix length, or names one where it declares none"; }
      { ok = lib.all (has visitors.environment.etc."cella/dump".source.text) [ "--exclude-database=demo " "--exclude-database=demo_template " "--exclude-database=demo_unfounded " "--exclude-database='demo_v_*'" "pg_dumpall" "zstd -q -o \"$1\"" ] && !(has scope.environment.etc."cella/dump".source.text "--exclude-database"); says = "the dump before a deploy keeps a demo's databases, or leaves out a scope's"; }
      { ok = scope.environment.etc."cella/dump".source.executable && scope.environment.etc."cella/dump".mode == "symlink"; says = "the dump is not a link to a script the store holds executable, which a deploy runs from a system before it switches"; }
      { ok = lib.elem "cella" (lib.toList scope.services.postgresql.settings.shared_preload_libraries) && scope.services.postgresql.settings."cella.key_file" == "/var/lib/cella-keys/notary.key"; says = "Postgres does not preload the notary with its key"; }
    ];
  failed = map (f: f.says) (lib.filter (f: !f.ok) facts);
in
pkgs.runCommand "cella-module-check" { } (
  # The dump each system's etc links to, built, is executable in the
  # store, before any activation could give it a mode.
  if failed == [ ] then ''
    for dump in ${scope.environment.etc."cella/dump".source} ${visitors.environment.etc."cella/dump".source}; do
      test -x "$dump" || { echo "$dump, the system's /etc/cella/dump, is not executable in the store, so a deploy cannot run it before it switches"; exit 1; }
    done
    echo "services.cella holds on a scope's host, a shared demo's and a visiting demo's" > $out
  '' else ''
    cat <<'EOF'
    ${lib.concatStringsSep "\n" failed}
    EOF
    exit 1
  ''
)
