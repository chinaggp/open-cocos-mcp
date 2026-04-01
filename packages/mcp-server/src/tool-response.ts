import { ToolStructuredResult } from "@open-cocos-mcp/shared-protocol";

export function toToolResponse(result: ToolStructuredResult): {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: Record<string, unknown>;
} {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(result, null, 2)
      }
    ],
    structuredContent: result as Record<string, unknown>
  };
}