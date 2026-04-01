import path from "node:path";
import { ErrorCode } from "@open-cocos-mcp/shared-protocol";

export class WorkspaceGuard {
  public constructor(
    private readonly workspaceRoot: string,
    private readonly allowedRoots: string[]
  ) {}

  public resolveAllowedPath(targetPath: string): string {
    const normalized = targetPath.replace(/\\/g, "/");
    const absolutePath = path.resolve(this.workspaceRoot, normalized);
    const relativePath = path.relative(this.workspaceRoot, absolutePath).replace(/\\/g, "/");

    if (relativePath.startsWith("../") || relativePath === "..") {
      this.throwGuardError(ErrorCode.UNAUTHORIZED_PATH, "path escapes workspace root", {
        targetPath,
        workspaceRoot: this.workspaceRoot
      });
    }

    const topLevelDirectory = relativePath.split("/")[0] ?? "";
    if (!this.allowedRoots.includes(topLevelDirectory)) {
      this.throwGuardError(ErrorCode.UNAUTHORIZED_PATH, "path is outside allowed roots", {
        targetPath,
        allowedRoots: this.allowedRoots
      });
    }

    return absolutePath;
  }

  public toRelativePath(absolutePath: string): string {
    return path.relative(this.workspaceRoot, absolutePath).replace(/\\/g, "/");
  }

  private throwGuardError(code: ErrorCode, message: string, details: Record<string, unknown>): never {
    const error = new Error(message);
    (error as Error & { code: ErrorCode; details: Record<string, unknown> }).code = code;
    (error as Error & { code: ErrorCode; details: Record<string, unknown> }).details = details;
    throw error;
  }
}