import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildServer } from "../dist/index.js";

describe("mcp server", () => {
  test("registers v1 tools", () => {
    const server = buildServer();

    assert.ok(server.toolNames.includes("get_project_info"));
    assert.ok(server.toolNames.includes("create_script"));
    assert.ok(server.toolNames.includes("refresh_asset_db"));
  });
});