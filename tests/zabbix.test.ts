import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  acknowledgeProblem,
  callApi,
  eventUrl,
  type FetchFunction,
  getDisplaySettings,
  getProblems,
  getVersion,
  hostProblemsUrl,
  type ProblemQuery,
  withSubgroups,
  ZabbixError,
} from "../src/shared/zabbix.ts";

// Fake server
interface Call {
  readonly url: string;
  readonly method: string;
  readonly params: Record<string, unknown>;
  readonly authorization: string | undefined;
}

type Handler = (params: Record<string, unknown>) => unknown;

function fakeServer(handlers: Record<string, Handler>): { readonly fetch: FetchFunction; readonly calls: Call[] } {
  const calls: Call[] = [];
  const fetch: FetchFunction = async (url, init) => {
    const body = JSON.parse(String(init.body)) as { method: string; params: Record<string, unknown>; id: number };
    const headers = init.headers as Record<string, string>;
    calls.push({ url, method: body.method, params: body.params, authorization: headers["Authorization"] });
    const handler = handlers[body.method];
    const payload = handler === undefined ? { error: { code: -32601, message: "Method not found.", data: body.method } } : { result: handler(body.params) };
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, ...payload }), { status: 200 });
  };
  return { fetch, calls };
}

const connection = { serverUrl: "https://zabbix.example.com", apiToken: "token" };

const query: ProblemQuery = {
  severities: [0, 1, 2, 3, 4, 5],
  acknowledgement: "all",
  showSuppressed: false,
  showSymptoms: false,
  includeGroupIds: [],
  excludeGroupIds: [],
  textFilters: { includeHosts: [], excludeHosts: [], includeProblems: [], excludeProblems: [], includeTags: [], excludeTags: [] },
  limit: 500,
};

function rawProblem(eventid: string, objectid: string, severity = "3") {
  return { eventid, objectid, clock: "1700000000", name: `Problem ${eventid}`, severity, acknowledged: "0", suppressed: "0", opdata: "" };
}

const groups = [
  { groupid: "1", name: "Linux" },
  { groupid: "2", name: "Linux/Web" },
  { groupid: "3", name: "Linux servers" },
  { groupid: "4", name: "Windows" },
];

describe("callApi", () => {
  test("sends JSON-RPC with the token as bearer", async () => {
    const server = fakeServer({ "problem.get": () => [] });
    await callApi(connection, "problem.get", { limit: 1 }, { fetch: server.fetch });
    assert.equal(server.calls[0]?.url, "https://zabbix.example.com/api_jsonrpc.php");
    assert.equal(server.calls[0]?.authorization, "Bearer token");
  });

  test("asks for the version without a token", async () => {
    const server = fakeServer({ "apiinfo.version": () => "8.0.0" });
    assert.equal(await getVersion(connection.serverUrl, { fetch: server.fetch }), "8.0.0");
    assert.equal(server.calls[0]?.authorization, undefined);
  });

  test("turns failures into errors of their kind", async () => {
    const kind = (expected: string) => (error: unknown) => error instanceof ZabbixError && error.kind === expected;
    const api = fakeServer({});
    await assert.rejects(callApi(connection, "problem.get", {}, { fetch: api.fetch }), kind("api"));
    await assert.rejects(
      callApi(connection, "problem.get", {}, { fetch: async () => new Response("Not found", { status: 404, statusText: "Not Found" }) }),
      kind("http"),
    );
    await assert.rejects(callApi(connection, "problem.get", {}, { fetch: async () => new Response("<html>", { status: 200 }) }), kind("response"));
    await assert.rejects(
      callApi(
        connection,
        "problem.get",
        {},
        {
          fetch: async () => {
            throw new TypeError("Failed to fetch");
          },
        },
      ),
      kind("network"),
    );
  });

  test("reports a redirect instead of following it", async () => {
    let redirect: RequestRedirect | undefined;
    const redirected: FetchFunction = async (_url, init) => {
      redirect = init.redirect;
      // What fetch returns for a redirect with redirect: "manual".
      return { type: "opaqueredirect", ok: false, status: 0, statusText: "" } as Response;
    };
    await assert.rejects(callApi(connection, "problem.get", {}, { fetch: redirected }), (error) => error instanceof ZabbixError && error.kind === "redirect");
    assert.equal(redirect, "manual");
  });
});

describe("getDisplaySettings", () => {
  test("reads the severity colours and the blink period", async () => {
    const server = fakeServer({ "settings.get": () => ({ severity_color_5: "FF0000", blink_period: "30s" }) });
    const display = await getDisplaySettings(connection, { fetch: server.fetch });
    assert.equal(display.severityStyles[5]?.color, "#FF0000");
    assert.equal(display.blinkSeconds, 30);
  });

  test("keeps the defaults when the role may not read the settings", async () => {
    const server = fakeServer({});
    const display = await getDisplaySettings(connection, { fetch: server.fetch });
    assert.equal(display.severityStyles[5]?.color, "#E45959");
    assert.equal(display.blinkSeconds, 120);
  });
});

describe("getProblems", () => {
  test("asks like the problem view of Zabbix and adds the hosts", async () => {
    const server = fakeServer({
      "problem.get": () => [rawProblem("12", "100", "5"), rawProblem("11", "101")],
      "trigger.get": () => [{ triggerid: "100", hosts: [{ hostid: "7", name: "web-01" }] }],
    });
    const problems = await getProblems(connection, query, { fetch: server.fetch });
    const problemCall = server.calls.find((call) => call.method === "problem.get");
    assert.equal(problemCall?.params["suppressed"], false);
    assert.equal(problemCall?.params["symptom"], false);
    assert.equal(problemCall?.params["recent"], false);
    assert.equal("acknowledged" in (problemCall?.params ?? {}), false);
    const triggerCall = server.calls.find((call) => call.method === "trigger.get");
    assert.equal(triggerCall?.params["monitored"], true);
    assert.equal(triggerCall?.params["skipDependent"], true);
    assert.deepEqual(problems, [
      {
        eventid: "12",
        triggerid: "100",
        name: "Problem 12",
        severity: 5,
        clock: 1700000000,
        acknowledged: false,
        suppressed: false,
        opdata: "",
        hosts: [{ hostid: "7", name: "web-01" }],
      },
    ]);
  });

  test("passes the filters of the settings", async () => {
    const server = fakeServer({ "problem.get": () => [] });
    await getProblems(
      connection,
      { ...query, severities: [4, 5], acknowledgement: "unacknowledged", showSuppressed: true, showSymptoms: true },
      { fetch: server.fetch },
    );
    const params = server.calls[0]?.params ?? {};
    assert.deepEqual(params["severities"], [4, 5]);
    assert.equal(params["acknowledged"], false);
    assert.equal("suppressed" in params, false);
    assert.equal("symptom" in params, false);
  });

  test("includes nested groups of the chosen groups", async () => {
    const server = fakeServer({ "hostgroup.get": () => groups, "problem.get": () => [] });
    await getProblems(connection, { ...query, includeGroupIds: ["1"] }, { fetch: server.fetch });
    const problemCall = server.calls.find((call) => call.method === "problem.get");
    assert.deepEqual(problemCall?.params["groupids"], ["1", "2"]);
  });

  test("leaves out hosts of excluded groups even when they are in a shown group", async () => {
    const server = fakeServer({
      "hostgroup.get": () => groups,
      "host.get": (params) => {
        const groupids = params["groupids"] as string[];
        return groupids.includes("4") ? [{ hostid: "40" }] : [{ hostid: "10" }, { hostid: "40" }];
      },
      "problem.get": () => [],
    });
    await getProblems(connection, { ...query, excludeGroupIds: ["4"] }, { fetch: server.fetch });
    const problemCall = server.calls.find((call) => call.method === "problem.get");
    assert.deepEqual(problemCall?.params["hostids"], ["10"]);
  });

  test("returns nothing when no chosen group exists any more", async () => {
    const server = fakeServer({ "hostgroup.get": () => groups });
    assert.deepEqual(await getProblems(connection, { ...query, includeGroupIds: ["99"] }, { fetch: server.fetch }), []);
    assert.equal(
      server.calls.some((call) => call.method === "problem.get"),
      false,
    );
  });

  test("reads further pages when problems of hidden triggers were dropped", async () => {
    const server = fakeServer({
      "problem.get": (params) => (params["eventid_till"] === undefined ? [rawProblem("20", "200"), rawProblem("19", "201")] : [rawProblem("18", "200")]),
      "trigger.get": () => [{ triggerid: "200", hosts: [] }],
    });
    const problems = await getProblems(connection, { ...query, limit: 2 }, { fetch: server.fetch });
    assert.deepEqual(
      problems.map((problem) => problem.eventid),
      ["20", "18"],
    );
    assert.equal(server.calls.filter((call) => call.method === "problem.get")[1]?.params["eventid_till"], "18");
  });

  test("asks for the tags only when a tag filter is set", async () => {
    const server = fakeServer({ "problem.get": () => [] });
    await getProblems(connection, { ...query, textFilters: { ...query.textFilters, includeHosts: ["web-*"] } }, { fetch: server.fetch });
    await getProblems(connection, { ...query, textFilters: { ...query.textFilters, excludeTags: ["scope:notice"] } }, { fetch: server.fetch });
    assert.equal("selectTags" in (server.calls[0]?.params ?? {}), false);
    assert.deepEqual(server.calls[1]?.params["selectTags"], ["tag", "value"]);
  });

  test("leaves out problems by host, name and tag and fills the limit from further pages", async () => {
    const tagged = (eventid: string, objectid: string, tags: { tag: string; value: string }[]) => ({ ...rawProblem(eventid, objectid), tags });
    const server = fakeServer({
      "problem.get": (params) =>
        params["eventid_till"] === undefined
          ? [tagged("30", "300", [{ tag: "scope", value: "performance" }]), tagged("29", "301", [{ tag: "scope", value: "notice" }])]
          : [tagged("28", "302", []), tagged("27", "300", [])],
      "trigger.get": () => [
        { triggerid: "300", hosts: [{ hostid: "1", name: "web-01" }] },
        { triggerid: "301", hosts: [{ hostid: "2", name: "web-02" }] },
        { triggerid: "302", hosts: [{ hostid: "3", name: "db-01" }] },
      ],
    });
    const textFilters = { ...query.textFilters, includeHosts: ["WEB-*"], excludeTags: ["scope:notice"] };
    const problems = await getProblems(connection, { ...query, textFilters, limit: 2 }, { fetch: server.fetch });
    assert.deepEqual(
      problems.map((problem) => problem.eventid),
      ["30", "27"],
    );
  });

  test("stops reading pages when the server ignores the event id to continue from", async () => {
    // Every problem belongs to a hidden trigger, so without the check the same full page would be read forever.
    const server = fakeServer({
      "problem.get": () => [rawProblem("20", "200"), rawProblem("19", "201")],
      "trigger.get": () => [],
    });
    const problems = await getProblems(connection, { ...query, limit: 2 }, { fetch: server.fetch });
    assert.deepEqual(problems, []);
    assert.equal(server.calls.filter((call) => call.method === "problem.get").length, 2);
  });

  test("stops reading pages at an event id that is not a number", async () => {
    const server = fakeServer({
      "problem.get": () => [rawProblem("20", "200"), rawProblem("abc", "201")],
      "trigger.get": () => [{ triggerid: "200", hosts: [] }],
    });
    const problems = await getProblems(connection, { ...query, limit: 2 }, { fetch: server.fetch });
    assert.deepEqual(
      problems.map((problem) => problem.eventid),
      ["20"],
    );
  });
});

describe("acknowledgeProblem", () => {
  test("acknowledges without a message", async () => {
    const server = fakeServer({ "event.acknowledge": () => ({ eventids: [12] }) });
    await acknowledgeProblem(connection, "12", "  ", { fetch: server.fetch });
    assert.deepEqual(server.calls[0]?.params, { eventids: ["12"], action: 2 });
  });

  test("adds the trimmed message", async () => {
    const server = fakeServer({ "event.acknowledge": () => ({ eventids: [12] }) });
    await acknowledgeProblem(connection, "12", " Looking into it. ", { fetch: server.fetch });
    assert.deepEqual(server.calls[0]?.params, { eventids: ["12"], action: 6, message: "Looking into it." });
  });

  test("passes on the answer of Zabbix when it refuses", async () => {
    const server = fakeServer({});
    await assert.rejects(acknowledgeProblem(connection, "12", "", { fetch: server.fetch }), (error) => error instanceof ZabbixError && error.kind === "api");
  });
});

describe("withSubgroups", () => {
  test("adds groups below the chosen ones but not groups with a similar name", () => {
    assert.deepEqual(withSubgroups(groups, ["1"]), ["1", "2"]);
    assert.deepEqual(withSubgroups(groups, ["2", "4"]), ["2", "4"]);
  });
});

describe("links", () => {
  test("open the event and the problems of a host", () => {
    assert.equal(eventUrl(connection.serverUrl, { triggerid: "100", eventid: "12" }), "https://zabbix.example.com/tr_events.php?triggerid=100&eventid=12");
    assert.equal(hostProblemsUrl(connection.serverUrl, "7"), "https://zabbix.example.com/zabbix.php?action=problem.view&filter_set=1&hostids%5B%5D=7");
  });
});
