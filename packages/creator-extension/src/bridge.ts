import { BridgeRequest, BridgeResponse, ErrorCode, RiskLevel } from "@open-cocos-mcp/shared-protocol";

export interface BridgeAdapter {
  getSceneOverview(payload: Record<string, unknown>): Promise<Record<string, unknown>>;
  refreshAssetDb(payload: Record<string, unknown>): Promise<Record<string, unknown>>;
  openAsset(payload: Record<string, unknown>): Promise<Record<string, unknown>>;
  findNodes(payload: Record<string, unknown>): Promise<Record<string, unknown>>;
  attachComponent(payload: Record<string, unknown>): Promise<Record<string, unknown>>;
}

export class DefaultBridgeAdapter implements BridgeAdapter {
  public async getSceneOverview(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return {
      scenePath: payload.scenePath ?? null,
      nodes: [],
      source: this.detectEditorSource()
    };
  }

  public async refreshAssetDb(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return {
      refreshed: true,
      directory: payload.directory ?? null,
      source: this.detectEditorSource()
    };
  }

  public async openAsset(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return {
      opened: true,
      assetPath: payload.assetPath ?? null,
      source: this.detectEditorSource()
    };
  }

  public async findNodes(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return {
      query: payload.query ?? null,
      matches: [],
      source: this.detectEditorSource()
    };
  }

  public async attachComponent(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return {
      attached: true,
      nodePath: payload.nodePath ?? null,
      componentPath: payload.componentPath ?? null,
      source: this.detectEditorSource()
    };
  }

  private detectEditorSource(): string {
    return typeof (globalThis as Record<string, unknown>).Editor === "undefined" ? "mock" : "creator";
  }
}

export async function handleBridgeRequest(
  adapter: BridgeAdapter,
  request: BridgeRequest<Record<string, unknown>>
): Promise<BridgeResponse<Record<string, unknown>>> {
  try {
    let data: Record<string, unknown>;
    switch (request.action) {
      case "get_scene_overview":
        data = await adapter.getSceneOverview(request.payload);
        break;
      case "refresh_asset_db":
        data = await adapter.refreshAssetDb(request.payload);
        break;
      case "open_asset":
        data = await adapter.openAsset(request.payload);
        break;
      case "find_nodes":
        data = await adapter.findNodes(request.payload);
        break;
      case "attach_component":
        data = await adapter.attachComponent(request.payload);
        break;
      default:
        return {
          requestId: request.requestId,
          success: false,
          error: {
            code: ErrorCode.ACTION_NOT_ALLOWED,
            message: `unsupported bridge action: ${request.action}`
          },
          riskLevel: RiskLevel.LOW,
          requiresConfirmation: false
        };
    }

    return {
      requestId: request.requestId,
      success: true,
      data,
      riskLevel: RiskLevel.LOW,
      requiresConfirmation: false
    };
  } catch (error) {
    return {
      requestId: request.requestId,
      success: false,
      error: {
        code: ErrorCode.EXECUTION_FAILED,
        message: error instanceof Error ? error.message : String(error)
      },
      riskLevel: RiskLevel.LOW,
      requiresConfirmation: false
    };
  }
}