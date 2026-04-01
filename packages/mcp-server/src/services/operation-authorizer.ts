import {
  createOperationToken,
  hashPayload,
  requiresConfirmation,
  RiskLevel,
  validateOperationToken
} from "@open-cocos-mcp/shared-protocol";

export interface OperationPlanResult {
  operationToken: string;
  requiresConfirmation: boolean;
  riskLevel: RiskLevel;
}

export class OperationAuthorizer {
  public constructor(
    private readonly workspaceRoot: string,
    private readonly ttlMs: number
  ) {}

  public createPlan(action: string, payload: unknown, riskLevel: RiskLevel): OperationPlanResult {
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + this.ttlMs);
    return {
      operationToken: createOperationToken({
        action,
        payloadHash: hashPayload(payload),
        workspaceRoot: this.workspaceRoot,
        riskLevel,
        createdAt: createdAt.toISOString(),
        expiresAt: expiresAt.toISOString()
      }),
      requiresConfirmation: requiresConfirmation(riskLevel),
      riskLevel
    };
  }

  public verify(action: string, payload: unknown, operationToken: string): void {
    validateOperationToken({
      token: operationToken,
      action,
      payload,
      workspaceRoot: this.workspaceRoot
    });
  }

  public ensureConfirmation(action: string, payload: unknown, riskLevel: RiskLevel, operationToken?: string): OperationPlanResult | null {
    if (!requiresConfirmation(riskLevel)) {
      return null;
    }

    if (!operationToken) {
      return this.createPlan(action, payload, riskLevel);
    }

    this.verify(action, payload, operationToken);
    return null;
  }
}