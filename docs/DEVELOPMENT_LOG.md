# TREK 个人化改造变更日志

此文件记录个人化改造的决策与验证，不替代上游版本发布日志。新记录按时间倒序追加，并与对应代码放在同一次提交中。

## 2026-07-23 — v3.2.2 高德真实验收与免费 Key 兼容

目标：

- 使用真实高德 Web 服务 Key 验收 PR #6 的四项 Provider 能力。
- 让仅有免费 POI v3 权限的 Key 也能完成 TREK 地点搜索与详情读取。
- 从本版本起使用 `agent/vX.Y.Z` 分支命名并同步应用版本。

已改动：

- 已发布草稿 PR #7，分支为 `agent/v3.2.2`，基线为 PR #6。
- 将用户提供的 Key 写入被 Git 忽略的本地 `server/.env`，真实值不进入版本控制。
- 真实请求确认输入提示、逆地理编码和 POI v3 可用；POI 2.0 v5 返回 `10012 / INSUFFICIENT_PRIVILEGES`。
- 搜索、周边搜索和详情改为优先 v5，遇到 `10012` 自动回退 v3。
- 兼容 POI v3 的 `tel`、`biz_ext.rating`、`biz_ext.opentime2`、`biz_ext.open_time` 和图片字段。
- 新增 `npm run verify:amap-live`，通过实际 `AmapMapProvider` 验证搜索、补全、详情和逆地理编码，输出不包含 Key。
- 根包、客户端、服务端、共享包和 Helm Chart 版本升级到 `3.2.2`。
- 分支规则改为 SemVer 命名的 `agent/vX.Y.Z`。

验证：

- 真实 Provider 冒烟通过：故宫搜索 20 条、自动补全 5 条、详情评分 4.9、逆地理编码成功。
- 地图 Provider/Service/Controller 单元测试 73/73 通过。
- 共享、服务端和客户端 TypeScript 类型检查通过。
- 完整生产构建、项目归属检查和中国区基线通过；中国区基线包含服务端 89/89、客户端 21/21、中文键一致性与中文审计。
- 本次 TypeScript 文件 ESLint 与全部变更文件 Prettier 检查通过。

实际执行：

```bash
npm run test --workspace=server -- tests/unit/nest/amap-map.provider.test.ts tests/unit/nest/map-provider.registry.test.ts tests/unit/nest/maps.service.test.ts tests/unit/nest/maps.controller.test.ts
npm run typecheck --workspace=shared
npm run typecheck --workspace=server
npm run typecheck --workspace=client
npm run build
npm run check:identity
npm run verify:cn-baseline
npm run verify:amap-live
```

下一步：

- 等待草稿 PR #7 的 CI。
- 下一个版本接入高德 JS API 底图；Web 服务 Key 不能代替 JS API Key 与安全密钥。

## 2026-07-23 — 高德 Web 服务 MVP（草稿 PR #6）

目标：

- 在 PR #5 的 Provider/坐标边界上接入高德 Web 服务 API。
- 建立后续会话可自动接手的路线图、当前状态和变更记录机制。

已改动：

- 新增 `AmapMapProvider`，覆盖 POI 搜索、输入提示、详情和逆地理编码。
- 有位置偏好时使用周边搜索，半径限制在高德支持范围内。
- Provider 请求前将 WGS-84 转为 GCJ-02，地点响应立即转回 WGS-84。
- 将额度超限映射为 HTTP 429，将 Key 缺失/类型错误映射为 HTTP 503，将上游故障映射为 HTTP 502。
- Key 不写入错误文本或日志。
- 新增根目录 `AGENTS.md`，要求以后每个功能提交同步维护项目状态、路线图和本日志。
- 创建本地 `server/.env`，启用中国区与 `amap` Provider；Key 槽位等待填入。

验证：

- 三端类型检查和完整生产构建通过。
- 服务端地图相关回归 215/215、共享层坐标与契约 8/8、客户端地点/API 回归 146/146。
- 中国区基线复跑通过：服务端 89/89、客户端 21/21，中文键一致性与中文审计通过。
- 本次服务端 TypeScript 文件 ESLint 为 0 error。
- 项目归属检查通过。

实际执行：

```bash
npm run test --workspace=server -- tests/unit/nest/amap-map.provider.test.ts tests/unit/nest/map-provider.registry.test.ts tests/unit/nest/maps.service.test.ts tests/unit/nest/maps.controller.test.ts tests/unit/services/mapsService.test.ts tests/integration/maps.test.ts
npm run test --workspace=shared -- src/maps/coordinates.spec.ts src/maps/maps.schema.spec.ts
npm run test --workspace=client -- src/components/Planner/PlaceFormModal.test.tsx tests/integration/api/client.test.ts
npm run typecheck --workspace=shared
npm run typecheck --workspace=server
npm run typecheck --workspace=client
npm run verify:cn-baseline
npm run check:identity
npm run build
```

`verify:cn-baseline` 必须在共享包构建完成后单独运行；不要与 `npm run build` 并行，否则构建清理 `shared/dist` 的瞬间可能造成服务端测试无法解析 `@trek/shared`。

高德变量说明写在 `docs/china-development.md`。本阶段不修改 `wiki/Environment-Variables.md` 和 `server/.env.example`，因为 GitHub 安全扫描会对这些含有旧凭据示例的整文件重新审核并拒绝上传。

待完成：

- 当前会话无法恢复用户先前发送的 Key 值，尚未执行真实高德请求冒烟。
- 在 `server/.env` 填入 Web 服务 Key 后，实际验证搜索、补全、详情和逆地理编码。

## 历史阶段摘要（截至 2026-07-23）

- PR #1：建立开发、安全、账号隔离和回归基线。
- PR #2：完成简体中文本地化。
- PR #3：完成中国实例默认值，并修复 Windows 下 Demo 启动脚本。
- PR #4：移除原作者商业导流和运行时归属，发布源切换到 `Amagami1/TREK`。
- PR #5：建立地图 Provider 注册表和 WGS-84/GCJ-02 坐标边界。
