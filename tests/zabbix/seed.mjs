// Fills the test Zabbix from compose.yaml with host groups, hosts and problems of every severity.
// Run it on the machine that runs Docker: node tests/zabbix/seed.mjs
// It writes an API token for Problemon and a login for the web frontend to tests/zabbix/output/.

import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { callZabbix, loginFile, outputFolder, pushValues, tokenFile, waitFor } from "./api.mjs";

// Constants
const zabbixUrl = (process.env.ZABBIX_URL ?? `http://localhost:${process.env.PROBLEMON_TEST_PORT ?? "8090"}`).replace(/\/+$/, "");
const databaseContainer = "problemon-test-postgres";
const tokenName = "Problemon test";
// The Admin user of a new Zabbix database.
const adminUserId = 1;
const frontendUser = "problemon";
const minute = 60;
const hour = 3600;
const day = 86_400;
const float = 0;
const unsigned = 3;

const groupNames = ["Production", "Production/Web", "Production/Database", "Staging", "Office", "Office/Printers", "Network", "Network/Switches"];

/** Each check is a trapper item with one trigger; age is how long ago the problem started. */
const hosts = [
  {
    host: "web-01",
    groups: ["Production/Web", "Linux servers"],
    checks: [
      {
        key: "system.cpu.load",
        name: "CPU load",
        type: float,
        value: 12.4,
        age: 42 * minute,
        trigger: "High CPU load",
        tags: [
          { tag: "component", value: "cpu" },
          { tag: "scope", value: "performance" },
        ],
        condition: ">8",
        priority: 3,
        opdata: "Load: {ITEM.LASTVALUE1}",
      },
      {
        key: "vfs.fs.pused[/var]",
        name: "Space used on /var",
        type: float,
        value: 97.2,
        age: 5 * hour,
        trigger: "Disk space is critically low on /var",
        tags: [
          { tag: "component", value: "storage" },
          { tag: "scope", value: "capacity" },
        ],
        condition: ">95",
        priority: 4,
        opdata: "Used: {ITEM.LASTVALUE1} %",
      },
      // Starts without a problem; the end-to-end test raises it to check the notification.
      {
        key: "vm.memory.utilization",
        name: "Memory utilization",
        type: float,
        value: 61.5,
        age: 30 * minute,
        trigger: "High memory utilization",
        tags: [
          { tag: "component", value: "memory" },
          { tag: "scope", value: "capacity" },
        ],
        condition: ">90",
        priority: 4,
        opdata: "Used: {ITEM.LASTVALUE1} %",
        startsOk: true,
      },
    ],
  },
  {
    host: "web-02",
    groups: ["Production/Web", "Linux servers"],
    checks: [
      {
        key: "web.http.status",
        name: "HTTP service",
        type: unsigned,
        value: 0,
        age: 7 * minute,
        trigger: "HTTP service is down",
        tags: [
          { tag: "component", value: "http" },
          { tag: "scope", value: "availability" },
        ],
        condition: "=0",
        priority: 5,
      },
      {
        key: "web.certificate.days",
        name: "Days until the certificate expires",
        type: unsigned,
        value: 6,
        age: 2 * day,
        trigger: "TLS certificate expires in less than 7 days",
        tags: [
          { tag: "component", value: "tls" },
          { tag: "scope", value: "notice" },
        ],
        condition: "<7",
        priority: 1,
        opdata: "{ITEM.LASTVALUE1} days left",
      },
    ],
  },
  {
    host: "db-01",
    groups: ["Production/Database", "Linux servers"],
    checks: [
      {
        key: "pgsql.replication.lag",
        name: "Replication lag",
        type: unsigned,
        value: 420,
        age: 26 * minute,
        trigger: "PostgreSQL replication lag is over 5 minutes",
        tags: [
          { tag: "component", value: "database" },
          { tag: "scope", value: "performance" },
        ],
        condition: ">300",
        priority: 4,
        opdata: "Lag: {ITEM.LASTVALUE1} s",
      },
      {
        key: "pgsql.connections",
        name: "Connections",
        type: unsigned,
        value: 190,
        age: 3 * hour,
        trigger: "Too many PostgreSQL connections",
        tags: [
          { tag: "component", value: "database" },
          { tag: "scope", value: "capacity" },
        ],
        condition: ">180",
        priority: 2,
        acknowledge: "Known, the pool size is raised tonight.",
      },
    ],
  },
  {
    host: "stage-app",
    groups: ["Staging"],
    maintenance: true,
    checks: [
      {
        key: "app.health",
        name: "Health check",
        type: unsigned,
        value: 0,
        age: 50 * minute,
        trigger: "Deployment health check failed",
        tags: [
          { tag: "component", value: "application" },
          { tag: "scope", value: "availability" },
        ],
        condition: "=0",
        priority: 3,
      },
    ],
  },
  {
    host: "printer-2nd-floor",
    groups: ["Office/Printers"],
    checks: [
      {
        key: "printer.toner",
        name: "Toner level",
        type: unsigned,
        value: 4,
        age: 4 * day,
        trigger: "Toner is low",
        tags: [
          { tag: "component", value: "printer" },
          { tag: "scope", value: "notice" },
        ],
        condition: "<5",
        priority: 0,
        opdata: "{ITEM.LASTVALUE1} %",
      },
      {
        key: "printer.jam",
        name: "Paper jam",
        type: unsigned,
        value: 1,
        age: 18 * minute,
        trigger: "Paper jam",
        tags: [
          { tag: "component", value: "printer" },
          { tag: "scope", value: "availability" },
        ],
        condition: "=1",
        priority: 2,
        acknowledge: "Someone is on the way.",
      },
    ],
  },
  {
    host: "core-switch",
    groups: ["Network/Switches"],
    checks: [
      {
        key: "net.if.status[Gi0/1]",
        name: "Status of Gi0/1",
        type: unsigned,
        value: 2,
        age: 12 * minute,
        trigger: "Interface Gi0/1 is down",
        tags: [
          { tag: "component", value: "network" },
          { tag: "scope", value: "availability" },
        ],
        condition: "=2",
        priority: 4,
      },
      // Depends on the interface, so the problem view of Zabbix and Problemon leave it out.
      {
        key: "net.uplink.ping",
        name: "Uplink reachable",
        type: unsigned,
        value: 0,
        age: 11 * minute,
        trigger: "Uplink is unreachable",
        tags: [
          { tag: "component", value: "network" },
          { tag: "scope", value: "availability" },
        ],
        condition: "=0",
        priority: 3,
        dependsOn: "net.if.status[Gi0/1]",
      },
    ],
  },
];

// API
function call(method, params, token) {
  return callZabbix(zabbixUrl, method, params, token);
}

// Token
/** Stores a new API token for Admin the way Zabbix does (SHA-512 of the token), so that no password is needed. */
function createToken() {
  const token = randomBytes(32).toString("hex");
  const sql = `
    DELETE FROM token WHERE name = '${tokenName}';
    INSERT INTO token (tokenid, name, description, userid, token, status, expires_at, created_at, creator_userid)
    VALUES ((SELECT COALESCE(MAX(tokenid), 0) + 1000 FROM token), '${tokenName}', 'Created by tests/zabbix/seed.mjs', ${adminUserId},
      encode(sha512(convert_to('${token}', 'UTF8')), 'hex'), 0, 0, EXTRACT(EPOCH FROM NOW())::integer, ${adminUserId});`;
  execFileSync("docker", ["exec", databaseContainer, "psql", "-U", "zabbix", "-d", "zabbix", "-v", "ON_ERROR_STOP=1", "-q", "-c", sql], {
    stdio: ["ignore", "ignore", "inherit"],
  });
  return token;
}

// Test data
async function createData(token) {
  const now = Math.floor(Date.now() / 1000);
  const existingGroups = await call("hostgroup.get", { output: ["groupid", "name"] }, token);
  const groupIds = new Map(existingGroups.map((group) => [group.name, group.groupid]));
  for (const name of groupNames.filter((group) => !groupIds.has(group))) {
    const result = await call("hostgroup.create", { name }, token);
    groupIds.set(name, result.groupids[0]);
  }

  const checks = [];
  const acknowledgements = [];
  for (const definition of hosts) {
    const { hostids } = await call("host.create", { host: definition.host, groups: definition.groups.map((name) => ({ groupid: groupIds.get(name) })) }, token);
    const hostid = hostids[0];
    const triggerIds = new Map();
    for (const check of definition.checks) {
      // history.push sends the values from the web container, so the trapper item has to allow its address.
      const item = { hostid, name: check.name, key_: check.key, type: 2, value_type: check.type, trapper_hosts: "0.0.0.0/0,::/0" };
      const { itemids } = await call("item.create", item, token);
      const trigger = {
        description: check.trigger,
        expression: `last(/${definition.host}/${check.key})${check.condition}`,
        priority: check.priority,
        manual_close: 1,
      };
      if (check.opdata) {
        trigger.opdata = check.opdata;
      }
      if (check.tags) {
        trigger.tags = check.tags;
      }
      if (check.dependsOn) {
        trigger.dependencies = [{ triggerid: triggerIds.get(check.dependsOn) }];
      }
      const { triggerids } = await call("trigger.create", trigger, token);
      triggerIds.set(check.key, triggerids[0]);
      checks.push({
        value: { itemid: itemids[0], value: String(check.value), clock: now - check.age },
        triggerid: triggerids[0],
        trigger: check.trigger,
        startsProblem: !check.startsOk,
        dependent: check.dependsOn !== undefined,
      });
      if (check.acknowledge) {
        acknowledgements.push({ triggerid: triggerids[0], message: check.acknowledge });
      }
    }
    if (definition.maintenance) {
      await call(
        "maintenance.create",
        {
          name: `Deployment of ${definition.host}`,
          active_since: now - day,
          active_till: now + 365 * day,
          hosts: [{ hostid }],
          timeperiods: [{ timeperiod_type: 0, start_date: now - day, period: 366 * day }],
        },
        token,
      );
    }
  }

  // A trigger does not fire while a trigger it depends on has a problem, so the dependent triggers get their values first.
  await sendUntilProblems(
    "the problems of dependent triggers",
    checks.filter((check) => check.dependent),
    token,
  );
  await sendUntilProblems(
    "the problems",
    checks.filter((check) => !check.dependent),
    token,
  );
  // The same values again with the current time, as monitoring would send them; operational data shows the last value only if it is recent.
  await pushValues(
    zabbixUrl,
    checks.map((check) => ({ ...check.value, clock: now })),
    token,
  );

  for (const acknowledgement of acknowledgements) {
    const [problem] = await call("problem.get", { output: ["eventid"], objectids: [acknowledgement.triggerid] }, token);
    await call("event.acknowledge", { eventids: [problem.eventid], action: 2 | 4, message: acknowledgement.message }, token);
  }
}

/** Sends the values of the checks until each check that starts with a problem has one. */
async function sendUntilProblems(description, checks, token) {
  const values = checks.map((check) => check.value);
  const expected = checks.filter((check) => check.startsProblem);
  // The server takes the new items from its configuration cache a few seconds after they were created.
  await waitFor("the server to accept the values", () => pushValues(zabbixUrl, values, token));
  await waitFor(description, async () => {
    const problems = await call("problem.get", { output: ["objectid"], source: 0, object: 0, objectids: expected.map((check) => check.triggerid) }, token);
    const missing = expected.filter((check) => !problems.some((problem) => problem.objectid === check.triggerid));
    if (missing.length === 0) {
      return true;
    }
    // A trigger created right after its item can still be missing from the configuration cache when the first value arrives.
    // Sending the values again lets it fire; triggers that already fired keep their problem and create no second one.
    await pushValues(zabbixUrl, values, token);
    throw new Error(`no problem yet for ${missing.map((check) => `"${check.trigger}"`).join(", ")}`);
  });
}

// Default host
/** The server container runs no agent, so the host "Zabbix server" of a new database would only add an "agent is not available" problem. */
async function disableDefaultHost(token) {
  const enabled = await call("host.get", { output: ["hostid"], filter: { host: ["Zabbix server"], status: 0 } }, token);
  for (const host of enabled) {
    await call("host.update", { hostid: host.hostid, status: 1 }, token);
  }
}

// Login
/** A super admin with a new random password for the web frontend, so that the default password of Admin is not needed. */
async function createFrontendLogin(token) {
  const password = randomBytes(18).toString("base64url");
  const [existing] = await call("user.get", { output: ["userid"], filter: { username: frontendUser } }, token);
  if (existing) {
    await call("user.update", { userid: existing.userid, passwd: password }, token);
  } else {
    const [role] = await call("role.get", { output: ["roleid"], filter: { name: "Super admin role" } }, token);
    const [group] = await call("usergroup.get", { output: ["usrgrpid"], filter: { name: "Zabbix administrators" } }, token);
    await call("user.create", { username: frontendUser, passwd: password, roleid: role.roleid, usrgrps: [{ usrgrpid: group.usrgrpid }] }, token);
  }
  writeFileSync(
    loginFile,
    `URL: ${zabbixUrl}
Username: ${frontendUser}
Password: ${password}
`,
  );
}

// Main
async function main() {
  const version = await waitFor(`Zabbix at ${zabbixUrl}`, () => call("apiinfo.version", {}));
  const token = await waitFor("the database", async () => createToken());
  mkdirSync(outputFolder, { recursive: true });
  writeFileSync(tokenFile, `${token}\n`);
  await waitFor("the token", () => call("user.checkAuthentication", { token }));
  const existing = await call("host.get", { output: ["hostid"], filter: { host: [hosts[0].host] } }, token);
  if (existing.length === 0) {
    await createData(token);
  }
  await disableDefaultHost(token);
  await createFrontendLogin(token);
  const problems = await call("problem.get", { countOutput: true, source: 0, object: 0 }, token);
  console.log(`Zabbix ${version} at ${zabbixUrl} has ${problems} problems.`);
  console.log(`API token for Problemon: ${fileURLToPath(tokenFile)}`);
  console.log(`Login for the web frontend: ${fileURLToPath(loginFile)}`);
}

await main();
