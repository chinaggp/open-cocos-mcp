import { createHash } from "node:crypto";
import { ErrorCode } from "./errors.js";
import { RiskLevel } from "./risk.js";

export interface OperationTokenPayload {
  action: string;
  payloadHash: string;
  workspaceRoot: string;
  riskLevel: RiskLevel;
  createdAt: string;
  expiresAt: string;
}

function stableStringify(value: unknown): string {
  if (value === null || value === undefined) {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }

  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`);
    return `{${entries.join(",")}}`;
  }

  return JSON.stringify(value);
}

export function hashPayload(payload: unknown): string {
  return createHash("sha256").update(stableStringify(payload)).digest("hex");
}

export function createOperationToken(payload: OperationTokenPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function parseOperationToken(token: string): OperationTokenPayload {
  return JSON.parse(Buffer.from(token, "base64url").toString("utf8")) as OperationTokenPayload;
}

export function validateOperationToken(args: {
  token: string;
  action: string;
  payload: unknown;
  workspaceRoot: string;
}): OperationTokenPayload {
  const decoded = parseOperationToken(args.token);
  const expiresAt = Date.parse(decoded.expiresAt);

  if (Number.isNaN(expiresAt) || expiresAt < Date.now()) {
    const error = new Error("operation token has expired");
    (error as Error & { code: ErrorCode }).code = ErrorCode.OPERATION_TOKEN_EXPIRED;
    throw error;
  }

  if (
    decoded.action !== args.action ||
    decoded.payloadHash !== hashPayload(args.payload) ||
    decoded.workspaceRoot !== args.workspaceRoot
  ) {
    const error = new Error("operation token does not match current request");
    (error as Error & { code: ErrorCode }).code = ErrorCode.INVALID_PARAMS;
    throw error;
  }

  return decoded;
}