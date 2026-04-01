export const DEFAULT_ALLOWED_ROOTS = ["assets", "settings", "extensions"];
export const DEFAULT_CREATOR_VERSION = "3.8.8";
export const DEFAULT_BRIDGE_PORT = 47821;
export const DEFAULT_OPERATION_TTL_MS = 5 * 60 * 1000;
export const TOOL_NAMES = [
  "get_project_info",
  "list_assets",
  "search_scripts",
  "get_scene_overview",
  "create_script",
  "update_script",
  "create_asset_text",
  "refresh_asset_db",
  "open_asset",
  "find_nodes",
  "attach_component"
] as const;