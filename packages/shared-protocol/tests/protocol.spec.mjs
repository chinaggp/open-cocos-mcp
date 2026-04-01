import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createOperationToken, parseOperationToken, RiskLevel } from "../dist/index.js";

describe("operation token", () => {
  test("encodes and decodes token payload", () => {
    const token = createOperationToken({
      action: "create_script",
      payloadHash: "abc123",
      workspaceRoot: "D:/workspace/project",
      riskLevel: RiskLevel.MEDIUM,
      createdAt: "2026-04-01T00:00:00.000Z",
      expiresAt: "2026-04-01T00:05:00.000Z"
    });

    const decoded = parseOperationToken(token);

    assert.equal(decoded.action, "create_script");
    assert.equal(decoded.riskLevel, RiskLevel.MEDIUM);
    assert.equal(decoded.payloadHash, "abc123");
  });
});