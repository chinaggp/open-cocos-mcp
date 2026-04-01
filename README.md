# open-cocos-mcp

基于 Cocos Creator 3.8.8 的本地 MCP 桥接工程，包含：

- `packages/shared-protocol`：共享协议、错误码、风险分级、确认 token
- `packages/mcp-server`：MCP Server、文件系统能力、桥接客户端
- `packages/creator-extension`：Cocos Creator 编辑器扩展桥接服务

## 当前实现范围

- 本地 HTTP 桥接
- `plan/apply` 两阶段确认
- 11 个 v1 工具的注册骨架
- 文件系统安全限制：默认仅允许 `assets/`、`settings/`、`extensions/`
- Creator 扩展默认使用可替换的 `DefaultBridgeAdapter`

## 开发

```bash
npm install
npm test
npm run build
```

## 接下来接入真实 Creator API 的位置

优先替换 `packages/creator-extension/src/bridge.ts` 里的 `DefaultBridgeAdapter`，将各个 action 映射到 Cocos Creator 3.8.8 扩展 API。