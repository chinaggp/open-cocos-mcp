import http from "node:http";
import { DefaultBridgeAdapter, handleBridgeRequest, BridgeAdapter } from "./bridge.js";

export interface BridgeServerOptions {
  host?: string;
  port?: number;
  adapter?: BridgeAdapter;
}

export function startBridgeServer(options: BridgeServerOptions = {}): http.Server {
  const adapter = options.adapter ?? new DefaultBridgeAdapter();
  const server = http.createServer(async (request, response) => {
    if (request.method !== "POST" || request.url !== "/bridge") {
      response.statusCode = 404;
      response.end();
      return;
    }

    const chunks: Buffer[] = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", async () => {
      const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const result = await handleBridgeRequest(adapter, payload);
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify(result));
    });
  });

  server.listen(options.port ?? 47821, options.host ?? "127.0.0.1");
  return server;
}