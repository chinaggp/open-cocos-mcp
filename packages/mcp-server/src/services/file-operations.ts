import { promises as fs } from "node:fs";
import path from "node:path";
import { ErrorCode } from "@open-cocos-mcp/shared-protocol";
import { WorkspaceGuard } from "./workspace-guard.js";

export interface ProjectInfo {
  workspaceRoot: string;
  creatorVersion: string;
  connected: boolean;
  allowedRoots: string[];
}

export interface AssetListItem {
  path: string;
  type: string;
}

export type ScriptTemplate = "component" | "manager" | "module";
export type UpdatePosition = "replace" | "before" | "after";

export class FileOperations {
  public constructor(
    private readonly workspaceRoot: string,
    private readonly guard: WorkspaceGuard,
    private readonly creatorVersion: string,
    private readonly allowedRoots: string[]
  ) {}

  public async getProjectInfo(): Promise<ProjectInfo> {
    return {
      workspaceRoot: this.workspaceRoot,
      creatorVersion: this.creatorVersion,
      connected: false,
      allowedRoots: this.allowedRoots
    };
  }

  public async listAssets(directory = "assets", name?: string, type?: string): Promise<AssetListItem[]> {
    const absoluteDirectory = this.guard.resolveAllowedPath(directory);
    const entries = await this.walk(absoluteDirectory);
    return entries
      .map((filePath) => ({
        path: this.guard.toRelativePath(filePath),
        type: path.extname(filePath).replace(".", "") || "file"
      }))
      .filter((item) => !name || item.path.includes(name))
      .filter((item) => !type || item.type === type)
      .sort((left, right) => left.path.localeCompare(right.path));
  }

  public async searchScripts(query?: string): Promise<string[]> {
    const results = await this.walk(this.guard.resolveAllowedPath("assets"));
    return results
      .filter((filePath) => filePath.endsWith(".ts"))
      .map((filePath) => this.guard.toRelativePath(filePath))
      .filter((filePath) => !query || filePath.toLowerCase().includes(query.toLowerCase()))
      .sort();
  }

  public async createScript(args: {
    targetPath: string;
    className: string;
    template: ScriptTemplate;
    overwrite?: boolean;
  }): Promise<{ changedFiles: string[]; content: string; existed: boolean }> {
    const absolutePath = this.guard.resolveAllowedPath(args.targetPath);
    const existed = await this.exists(absolutePath);
    if (existed && !args.overwrite) {
      this.throwError(ErrorCode.ACTION_NOT_ALLOWED, "target script already exists", { targetPath: args.targetPath });
    }

    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    const content = this.buildScriptTemplate(args.className, args.template);
    await fs.writeFile(absolutePath, content, "utf8");
    return {
      changedFiles: [this.guard.toRelativePath(absolutePath)],
      content,
      existed
    };
  }

  public async updateScript(args: {
    targetPath: string;
    content: string;
    position: UpdatePosition;
    anchor?: string;
  }): Promise<{ changedFiles: string[]; content: string }> {
    const absolutePath = this.guard.resolveAllowedPath(args.targetPath);
    if (!(await this.exists(absolutePath))) {
      this.throwError(ErrorCode.ASSET_NOT_FOUND, "target script does not exist", { targetPath: args.targetPath });
    }

    const current = await fs.readFile(absolutePath, "utf8");
    const next = this.applyUpdate(current, args.content, args.position, args.anchor);
    await fs.writeFile(absolutePath, next, "utf8");
    return {
      changedFiles: [this.guard.toRelativePath(absolutePath)],
      content: next
    };
  }

  public async createAssetText(args: {
    targetPath: string;
    content: string;
    overwrite?: boolean;
  }): Promise<{ changedFiles: string[]; existed: boolean }> {
    const absolutePath = this.guard.resolveAllowedPath(args.targetPath);
    const existed = await this.exists(absolutePath);
    if (existed && !args.overwrite) {
      this.throwError(ErrorCode.ACTION_NOT_ALLOWED, "target asset already exists", { targetPath: args.targetPath });
    }

    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(absolutePath, args.content, "utf8");
    return {
      changedFiles: [this.guard.toRelativePath(absolutePath)],
      existed
    };
  }

  private async walk(directory: string): Promise<string[]> {
    if (!(await this.exists(directory))) {
      return [];
    }

    const entries = await fs.readdir(directory, { withFileTypes: true });
    const results: string[] = [];
    for (const entry of entries) {
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        results.push(...(await this.walk(absolutePath)));
      } else {
        results.push(absolutePath);
      }
    }

    return results;
  }

  private async exists(targetPath: string): Promise<boolean> {
    try {
      await fs.access(targetPath);
      return true;
    } catch {
      return false;
    }
  }

  private applyUpdate(current: string, nextContent: string, position: UpdatePosition, anchor?: string): string {
    if (position === "replace") {
      return nextContent;
    }

    if (!anchor) {
      this.throwError(ErrorCode.INVALID_PARAMS, "anchor is required for before/after updates", { position });
    }

    const index = current.indexOf(anchor);
    if (index === -1) {
      this.throwError(ErrorCode.INVALID_PARAMS, "anchor was not found in target script", { anchor });
    }

    if (position === "before") {
      return `${current.slice(0, index)}${nextContent}${current.slice(index)}`;
    }

    return `${current.slice(0, index + anchor.length)}${nextContent}${current.slice(index + anchor.length)}`;
  }

  private buildScriptTemplate(className: string, template: ScriptTemplate): string {
    if (template === "module") {
      return `export function ${className.charAt(0).toLowerCase()}${className.slice(1)}(): void {\n  // TODO: implement ${className}\n}\n`;
    }

    if (template === "manager") {
      return `export class ${className} {\n  public initialize(): void {\n    // TODO: initialize ${className}\n  }\n}\n`;
    }

    return `import { _decorator, Component } from "cc";\n\nconst { ccclass } = _decorator;\n\n@ccclass("${className}")\nexport class ${className} extends Component {\n  protected start(): void {\n    // TODO: start ${className}\n  }\n}\n`;
  }

  private throwError(code: ErrorCode, message: string, details: Record<string, unknown>): never {
    const error = new Error(message);
    (error as Error & { code: ErrorCode; details: Record<string, unknown> }).code = code;
    (error as Error & { code: ErrorCode; details: Record<string, unknown> }).details = details;
    throw error;
  }
}