export enum RiskLevel {
  SAFE = "safe",
  LOW = "low",
  MEDIUM = "medium",
  HIGH = "high"
}

export function requiresConfirmation(riskLevel: RiskLevel): boolean {
  return riskLevel === RiskLevel.MEDIUM || riskLevel === RiskLevel.HIGH;
}