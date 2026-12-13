import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { neonConfig } from "@neondatabase/serverless";

export const config = JSON.parse(readFileSync(process.env.LOCAL_CMS_TEST_CONFIG, "utf8"));

if (config.dbMode !== "unset") {
  assert.ok(typeof config.appUrl === "string" && config.appUrl.startsWith("postgresql://"));
  const url = new URL(config.appUrl);
  assert.equal(url.hostname, "127.0.0.1");
  const targetProxyPort = config.dbMode === "unreachable" ? config.closedPort : config.proxyPort;
  assert.ok(Number.isInteger(targetProxyPort) && targetProxyPort > 0);

  for (const key of ["DATABASE_URL", "DATABASE_URL_UNPOOLED", "TEST_DATABASE_URL"]) {
    process.env[key] = config.appUrl;
  }

  const require = createRequire(import.meta.url);
  for (const driverConfig of [neonConfig, require("@neondatabase/serverless").neonConfig]) {
    driverConfig.wsProxy = () => `127.0.0.1:${targetProxyPort}`;
    driverConfig.useSecureWebSocket = false;
    driverConfig.pipelineConnect = false;
    driverConfig.poolQueryViaFetch = false;
  }
} else {
  for (const key of ["DATABASE_URL", "DATABASE_URL_UNPOOLED", "TEST_DATABASE_URL"]) {
    delete process.env[key];
  }
}
