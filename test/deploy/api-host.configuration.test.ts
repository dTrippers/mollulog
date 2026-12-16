import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "@jest/globals";

const wranglerConfig = readFileSync(resolve(process.cwd(), "wrangler.jsonc"), "utf8");

describe("web Worker configuration after the API moved to its own Worker", () => {
  it("runs only /v1 paths through the Worker first while keeping the SPA fallback for other assets", () => {
    const assets = wranglerConfig.match(/"assets"\s*:\s*\{([^}]+)\}/)?.[1] ?? "";

    expect(assets).toMatch(/"run_worker_first"\s*:\s*\[\s*"\/v1"\s*,\s*"\/v1\/\*"\s*\]/);
    expect(assets).toMatch(/"not_found_handling"\s*:\s*"single-page-application"/);
  });

  it("no longer routes the API hostname or binds the API read limiter", () => {
    expect(wranglerConfig).not.toMatch(/"pattern"\s*:\s*"api\.mollulog\.net"/);
    expect(wranglerConfig).not.toContain("API_READ_RATE_LIMITER");
  });

  it("keeps API_HOST in production only, so /v1 on the web host points callers to the API host", () => {
    const stagingOffset = wranglerConfig.indexOf('"staging": {');
    const productionOffset = wranglerConfig.indexOf('"production": {');
    expect(stagingOffset).toBeGreaterThanOrEqual(0);
    expect(productionOffset).toBeGreaterThan(stagingOffset);

    expect(wranglerConfig.slice(productionOffset)).toMatch(/"API_HOST"\s*:\s*"api\.mollulog\.net"/);
    expect(wranglerConfig.slice(stagingOffset, productionOffset)).not.toContain('"API_HOST"');
    expect(wranglerConfig.match(/"API_HOST"/g)).toHaveLength(1);
  });
});
