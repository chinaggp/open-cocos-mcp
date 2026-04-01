import {
  BridgeRequest,
  BridgeResponse,
  ErrorCode,
  requiresConfirmation,
  RiskLevel
} from "@open-cocos-mcp/shared-protocol";

export class BridgeClient {
  public constructor(private readonly baseUrl: string) {}

  public async invoke<TData = Record<string, unknown>, TPayload = Record<string, unknown>>(
    request: BridgeRequest<TPayload>
  ): Promise<BridgeResponse<TData>> {
    const endpoint = new URL("/bridge", this.baseUrl);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify(request)
      });

      return (await response.json()) as BridgeResponse<TData>;
    } catch (error) {
      return {
        requestId: request.requestId,
        success: false,
        error: {
          code: ErrorCode.CREATOR_NOT_CONNECTED,
          message: error instanceof Error ? error.message : String(error)
        },
        riskLevel: RiskLevel.LOW,
        requiresConfirmation: requiresConfirmation(RiskLevel.LOW)
      };
    }
  }
}