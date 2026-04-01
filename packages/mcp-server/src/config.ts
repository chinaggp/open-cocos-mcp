import path from "node:path";
import {
  DEFAULT_ALLOWED_ROOTS,
  DEFAULT_BRIDGE_PORT,
  DEFAULT_CREATOR_VERSION,
  DEFAULT_OPERATION_TTL_MS
} from "./constants.js";

export interface ServerConfig {
  workspaceRoot: string;
  creatorVersion: string;
  bridgeBaseUrl: string;
  allowedRoots: string[];
  operationTtlMs: number;
  allowedMenuCommands: string[];
}

export function resolveConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const workspaceRoot = path.resolve(overrides.workspaceRoot ?? process.cwd());
  return {
    workspaceRoot,
    creatorVersion: overrides.creatorVersion ?? DEFAULT_CREATOR_VERSION,
    bridgeBaseUrl: overrides.bridgeBaseUrl ?? `http://127.0.0.1:${DEFAULT_BRIDGE_PORT}`,
    allowedRoots: overrides.allowedRoots ?? DEFAULT_ALLOWED_ROOTS,
    operationTtlMs: overrides.operationTtlMs ?? DEFAULT_OPERATION_TTL_MS,
    allowedMenuCommands: overrides.allowedMenuCommands ?? []
  };
}