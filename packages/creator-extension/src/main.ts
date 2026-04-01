import type http from "node:http";
import { startBridgeServer } from "./server.js";

let server: http.Server | undefined;

export function load(): void {
  if (!server) {
    server = startBridgeServer();
  }
}

export function unload(): void {
  if (server) {
    server.close();
    server = undefined;
  }
}

export { startBridgeServer } from "./server.js";