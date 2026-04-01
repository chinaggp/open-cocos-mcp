import { BridgeError } from "./errors.js";
import { RiskLevel } from "./risk.js";

export interface BridgeRequest<TPayload = Record<string, unknown>> {
  requestId: string;
  action: string;
  payload: TPayload;
  workspaceRoot: string;
  dryRun?: boolean;
  timeoutMs?: number;
}

export interface BridgeResponse<TData = Record<string, unknown>> {
  requestId: string;
  success: boolean;
  data?: TData;
  error?: BridgeError;
  warnings?: string[];
  riskLevel: RiskLevel;
  requiresConfirmation: boolean;
}

export interface ToolStructuredResult extends Record<string, unknown> {
  summary: string;
  changedFiles: string[];
  editorActions: string[];
  riskLevel: RiskLevel;
  nextSuggestedActions: string[];
  requiresConfirmation?: boolean;
  operationToken?: string;
  data?: Record<string, unknown>;
}