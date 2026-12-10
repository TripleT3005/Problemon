// JSON-RPC client for the test Zabbix, shared by the seed script and the end-to-end tests.

// Constants
/**
 * The address of the test Zabbix from compose.yaml on this machine, at the port that PROBLEMON_TEST_PORT can move;
 * ZABBIX_URL names another address, for example the one inside the Docker network.
 */
export const testZabbixUrl = (process.env.ZABBIX_URL ?? `http://localhost:${process.env.PROBLEMON_TEST_PORT ?? "8090"}`).replace(/\/+$/, "");

// State
let requestId = 0;

// Calls
export async function callZabbix(zabbixUrl, method, params, token) {
  requestId += 1;
  const headers = { "Content-Type": "application/json-rpc" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${zabbixUrl}/api_jsonrpc.php`, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", method, params, id: requestId }),
  });
  const data = await response.json();
  if (data.error) {
    throw new Error(`${method}: ${data.error.message} ${data.error.data ?? ""}`.trim());
  }
  return data.result;
}

/** Sends values to trapper items, as monitoring would. */
export async function pushValues(zabbixUrl, values, token) {
  const result = await callZabbix(zabbixUrl, "history.push", values, token);
  const errors = result.data.filter((item) => item.error).map((item) => item.error);
  if (errors.length > 0) {
    throw new Error(errors[0]);
  }
  return true;
}

export async function waitFor(description, check, timeoutSeconds = 180) {
  const end = Date.now() + timeoutSeconds * 1000;
  let lastError = null;
  while (Date.now() < end) {
    try {
      const result = await check();
      if (result) {
        return result;
      }
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Timed out waiting for ${description}${lastError ? `: ${lastError.message}` : ""}`);
}

// Files
export const outputFolder = new URL("./output/", import.meta.url);
export const tokenFile = new URL("api-token.txt", outputFolder);
export const loginFile = new URL("frontend-login.txt", outputFolder);

export function parseLogin(text) {
  const field = (name) => new RegExp(`^${name}: (.*)$`, "m").exec(text)?.[1] ?? "";
  return { username: field("Username"), password: field("Password") };
}
