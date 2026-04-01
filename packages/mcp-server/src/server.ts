import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ErrorCode, requiresConfirmation, RiskLevel, ToolStructuredResult } from "@open-cocos-mcp/shared-protocol";
import { z } from "zod";
import { resolveConfig, type ServerConfig } from "./config.js";
import { TOOL_NAMES } from "./constants.js";
import { BridgeClient } from "./services/bridge-client.js";
import { FileOperations } from "./services/file-operations.js";
import { OperationAuthorizer } from "./services/operation-authorizer.js";
import { WorkspaceGuard } from "./services/workspace-guard.js";
import { toToolResponse } from "./tool-response.js";

interface BuiltServer {
  server: McpServer;
  toolNames: string[];
  config: ServerConfig;
}

const writeModeSchema = z.enum(["plan", "apply"]).optional().describe("Use plan for preview and apply for execution.");
const operationTokenSchema = z.string().optional().describe("Operation token returned by a previous plan call.");

function createResult(args: Partial<ToolStructuredResult> & Pick<ToolStructuredResult, "summary" | "riskLevel">): ToolStructuredResult {
  return {
    changedFiles: [],
    editorActions: [],
    nextSuggestedActions: [],
    data: {},
    ...args
  };
}

function planOrApply(args: {
  action: string;
  payload: Record<string, unknown>;
  riskLevel: RiskLevel;
  mode?: "plan" | "apply";
  operationToken?: string;
  authorizer: OperationAuthorizer;
  summary: string;
  changedFiles?: string[];
  editorActions?: string[];
  nextSuggestedActions?: string[];
}): ToolStructuredResult | null {
  if (args.mode === "plan" || (requiresConfirmation(args.riskLevel) && !args.operationToken)) {
    const plan = args.authorizer.createPlan(args.action, args.payload, args.riskLevel);
    return createResult({
      summary: args.summary,
      riskLevel: args.riskLevel,
      changedFiles: args.changedFiles ?? [],
      editorActions: args.editorActions ?? [],
      nextSuggestedActions: args.nextSuggestedActions ?? ["Retry with mode=apply and the returned operationToken."],
      requiresConfirmation: plan.requiresConfirmation,
      operationToken: plan.operationToken,
      data: {
        action: args.action,
        preview: true
      }
    });
  }

  if (requiresConfirmation(args.riskLevel) && args.operationToken) {
    args.authorizer.verify(args.action, args.payload, args.operationToken);
  }

  return null;
}

function normalizeError(error: unknown): ToolStructuredResult {
  const code = (error as { code?: ErrorCode }).code ?? ErrorCode.EXECUTION_FAILED;
  const details = (error as { details?: Record<string, unknown> }).details ?? {};
  return createResult({
    summary: error instanceof Error ? error.message : String(error),
    riskLevel: RiskLevel.SAFE,
    nextSuggestedActions: ["Check the request payload and Creator bridge connectivity."],
    data: {
      error: {
        code,
        details
      }
    }
  });
}

export function buildServer(overrides: Partial<ServerConfig> = {}): BuiltServer {
  const config = resolveConfig(overrides);
  const guard = new WorkspaceGuard(config.workspaceRoot, config.allowedRoots);
  const fileOperations = new FileOperations(config.workspaceRoot, guard, config.creatorVersion, config.allowedRoots);
  const bridgeClient = new BridgeClient(config.bridgeBaseUrl);
  const authorizer = new OperationAuthorizer(config.workspaceRoot, config.operationTtlMs);
  const mcpServer = new McpServer({
    name: "cocos-creator-mcp-server",
    version: "0.1.0"
  });
  const toolNames = [...TOOL_NAMES];

  mcpServer.registerTool(
    "get_project_info",
    {
      title: "Get Project Info",
      description: "Read workspace metadata, Creator version, and allowed directories.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async () => {
      const info = await fileOperations.getProjectInfo();
      return toToolResponse(createResult({
        summary: "Project info loaded.",
        riskLevel: RiskLevel.SAFE,
        data: info as unknown as Record<string, unknown>,
        nextSuggestedActions: ["Call list_assets to inspect project files.", "Call search_scripts to inspect TypeScript files."]
      }));
    }
  );

  mcpServer.registerTool(
    "list_assets",
    {
      title: "List Assets",
      description: "List files inside allowed project roots.",
      inputSchema: z.object({
        directory: z.string().optional(),
        name: z.string().optional(),
        type: z.string().optional()
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async ({ directory, name, type }) => {
      try {
        const assets = await fileOperations.listAssets(directory, name, type);
        return toToolResponse(createResult({
          summary: `Listed ${assets.length} assets.`,
          riskLevel: RiskLevel.SAFE,
          data: { assets }
        }));
      } catch (error) {
        return toToolResponse(normalizeError(error));
      }
    }
  );

  mcpServer.registerTool(
    "search_scripts",
    {
      title: "Search Scripts",
      description: "Search TypeScript files inside assets.",
      inputSchema: z.object({ query: z.string().optional() }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async ({ query }) => {
      try {
        const scripts = await fileOperations.searchScripts(query);
        return toToolResponse(createResult({
          summary: `Found ${scripts.length} scripts.`,
          riskLevel: RiskLevel.SAFE,
          data: { scripts }
        }));
      } catch (error) {
        return toToolResponse(normalizeError(error));
      }
    }
  );

  mcpServer.registerTool(
    "get_scene_overview",
    {
      title: "Get Scene Overview",
      description: "Read a scene overview through the Creator bridge.",
      inputSchema: z.object({ scenePath: z.string().optional() }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async ({ scenePath }) => {
      const response = await bridgeClient.invoke({
        requestId: randomUUID(),
        action: "get_scene_overview",
        payload: { scenePath },
        workspaceRoot: config.workspaceRoot,
        dryRun: false
      });

      if (!response.success) {
        return toToolResponse(normalizeError(new Error(response.error?.message ?? "Failed to read scene overview.")));
      }

      return toToolResponse(createResult({
        summary: "Scene overview loaded.",
        riskLevel: RiskLevel.SAFE,
        data: response.data as Record<string, unknown>
      }));
    }
  );

  mcpServer.registerTool(
    "create_script",
    {
      title: "Create Script",
      description: "Create a new TypeScript script template.",
      inputSchema: z.object({
        targetPath: z.string(),
        className: z.string(),
        template: z.enum(["component", "manager", "module"]),
        overwrite: z.boolean().optional(),
        mode: writeModeSchema,
        operationToken: operationTokenSchema
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async ({ targetPath, className, template, overwrite, mode, operationToken }) => {
      try {
        const riskLevel = overwrite ? RiskLevel.HIGH : RiskLevel.LOW;
        const payload = { targetPath, className, template, overwrite: overwrite ?? false };
        const preview = planOrApply({
          action: "create_script",
          payload,
          riskLevel,
          mode,
          operationToken,
          authorizer,
          summary: `Create script preview for ${targetPath}.`,
          changedFiles: [targetPath]
        });
        if (preview) {
          return toToolResponse(preview);
        }

        const result = await fileOperations.createScript({ targetPath, className, template, overwrite });
        return toToolResponse(createResult({
          summary: `Created script ${targetPath}.`,
          riskLevel,
          changedFiles: result.changedFiles,
          nextSuggestedActions: ["Call refresh_asset_db.", "Call open_asset."] ,
          data: { content: result.content }
        }));
      } catch (error) {
        return toToolResponse(normalizeError(error));
      }
    }
  );

  mcpServer.registerTool(
    "update_script",
    {
      title: "Update Script",
      description: "Replace or patch a script using a simple anchor strategy.",
      inputSchema: z.object({
        targetPath: z.string(),
        content: z.string(),
        position: z.enum(["replace", "before", "after"]).default("replace"),
        anchor: z.string().optional(),
        mode: writeModeSchema,
        operationToken: operationTokenSchema
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async ({ targetPath, content, position, anchor, mode, operationToken }) => {
      try {
        const payload = { targetPath, content, position, anchor };
        const preview = planOrApply({
          action: "update_script",
          payload,
          riskLevel: RiskLevel.MEDIUM,
          mode,
          operationToken,
          authorizer,
          summary: `Update script preview for ${targetPath}.`,
          changedFiles: [targetPath]
        });
        if (preview) {
          return toToolResponse(preview);
        }

        const result = await fileOperations.updateScript({ targetPath, content, position, anchor });
        return toToolResponse(createResult({
          summary: `Updated script ${targetPath}.`,
          riskLevel: RiskLevel.MEDIUM,
          changedFiles: result.changedFiles,
          nextSuggestedActions: ["Call refresh_asset_db."],
          data: { content: result.content }
        }));
      } catch (error) {
        return toToolResponse(normalizeError(error));
      }
    }
  );

  mcpServer.registerTool(
    "create_asset_text",
    {
      title: "Create Text Asset",
      description: "Create a text asset such as JSON or configuration files.",
      inputSchema: z.object({
        targetPath: z.string(),
        content: z.string(),
        overwrite: z.boolean().optional(),
        mode: writeModeSchema,
        operationToken: operationTokenSchema
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async ({ targetPath, content, overwrite, mode, operationToken }) => {
      try {
        const riskLevel = overwrite ? RiskLevel.HIGH : RiskLevel.LOW;
        const payload = { targetPath, content, overwrite: overwrite ?? false };
        const preview = planOrApply({
          action: "create_asset_text",
          payload,
          riskLevel,
          mode,
          operationToken,
          authorizer,
          summary: `Create text asset preview for ${targetPath}.`,
          changedFiles: [targetPath]
        });
        if (preview) {
          return toToolResponse(preview);
        }

        const result = await fileOperations.createAssetText({ targetPath, content, overwrite });
        return toToolResponse(createResult({
          summary: `Created text asset ${targetPath}.`,
          riskLevel,
          changedFiles: result.changedFiles,
          nextSuggestedActions: ["Call refresh_asset_db."]
        }));
      } catch (error) {
        return toToolResponse(normalizeError(error));
      }
    }
  );

  mcpServer.registerTool(
    "refresh_asset_db",
    {
      title: "Refresh Asset DB",
      description: "Ask Creator to refresh the asset database.",
      inputSchema: z.object({ directory: z.string().optional() }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async ({ directory }) => {
      const response = await bridgeClient.invoke({
        requestId: randomUUID(),
        action: "refresh_asset_db",
        payload: { directory },
        workspaceRoot: config.workspaceRoot,
        dryRun: false
      });

      if (!response.success) {
        return toToolResponse(normalizeError(new Error(response.error?.message ?? "Failed to refresh asset database.")));
      }

      return toToolResponse(createResult({
        summary: "Requested asset database refresh.",
        riskLevel: RiskLevel.LOW,
        editorActions: ["refresh_asset_db"],
        data: response.data as Record<string, unknown>
      }));
    }
  );

  mcpServer.registerTool(
    "open_asset",
    {
      title: "Open Asset",
      description: "Ask Creator to open the specified asset.",
      inputSchema: z.object({ assetPath: z.string() }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async ({ assetPath }) => {
      const response = await bridgeClient.invoke({
        requestId: randomUUID(),
        action: "open_asset",
        payload: { assetPath },
        workspaceRoot: config.workspaceRoot,
        dryRun: false
      });

      if (!response.success) {
        return toToolResponse(normalizeError(new Error(response.error?.message ?? "Failed to open asset.")));
      }

      return toToolResponse(createResult({
        summary: `Requested asset open for ${assetPath}.`,
        riskLevel: RiskLevel.LOW,
        editorActions: ["open_asset"],
        data: response.data as Record<string, unknown>
      }));
    }
  );

  mcpServer.registerTool(
    "find_nodes",
    {
      title: "Find Nodes",
      description: "Find nodes in the active scene by path or name.",
      inputSchema: z.object({ query: z.string() }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async ({ query }) => {
      const response = await bridgeClient.invoke({
        requestId: randomUUID(),
        action: "find_nodes",
        payload: { query },
        workspaceRoot: config.workspaceRoot,
        dryRun: false
      });

      if (!response.success) {
        return toToolResponse(normalizeError(new Error(response.error?.message ?? "Failed to find nodes.")));
      }

      return toToolResponse(createResult({
        summary: `Node query completed for ${query}.`,
        riskLevel: RiskLevel.SAFE,
        data: response.data as Record<string, unknown>
      }));
    }
  );

  mcpServer.registerTool(
    "attach_component",
    {
      title: "Attach Component",
      description: "Attach a script component to a node through the Creator bridge.",
      inputSchema: z.object({
        nodePath: z.string(),
        componentPath: z.string(),
        mode: writeModeSchema,
        operationToken: operationTokenSchema
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async ({ nodePath, componentPath, mode, operationToken }) => {
      try {
        const payload = { nodePath, componentPath };
        const preview = planOrApply({
          action: "attach_component",
          payload,
          riskLevel: RiskLevel.MEDIUM,
          mode,
          operationToken,
          authorizer,
          summary: `Attach component preview for ${nodePath}.`,
          editorActions: ["attach_component"]
        });
        if (preview) {
          return toToolResponse(preview);
        }

        const response = await bridgeClient.invoke({
          requestId: randomUUID(),
          action: "attach_component",
          payload,
          workspaceRoot: config.workspaceRoot,
          dryRun: false
        });

        if (!response.success) {
          return toToolResponse(normalizeError(new Error(response.error?.message ?? "Failed to attach component.")));
        }

        return toToolResponse(createResult({
          summary: `Attached ${componentPath} to ${nodePath}.`,
          riskLevel: RiskLevel.MEDIUM,
          editorActions: ["attach_component"],
          nextSuggestedActions: ["Call get_scene_overview to inspect scene state."],
          data: response.data as Record<string, unknown>
        }));
      } catch (error) {
        return toToolResponse(normalizeError(error));
      }
    }
  );

  return {
    server: mcpServer,
    toolNames,
    config
  };
}

export async function runStdioServer(overrides: Partial<ServerConfig> = {}): Promise<void> {
  const built = buildServer(overrides);
  const transport = new StdioServerTransport();
  await built.server.connect(transport);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  runStdioServer().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}