# TREK 中国大陆适配开发说明

本分支面向个人和亲友自托管场景，目标是在保留 TREK 出境旅行能力的同时，让国内旅行在不依赖 VPN 的情况下完成地点搜索、地图展示、路线规划与协作执行。

## 开发环境

推荐使用与仓库 CI 一致的 Node.js 24，并从仓库根目录安装和启动：

```bash
npm ci
npm run dev
```

生产构建仍使用原有命令：

```bash
npm run build
```

## 安全的 Demo 预览

不要在已经创建过真实账号的数据库上临时开启 `DEMO_MODE`。Demo 初始化会创建固定示例账号并按计划重置数据；复用正式数据库既可能产生账号冲突，也存在误重置数据的风险。

仓库提供了跨平台的隔离预览命令：

```bash
npm run dev:demo:reset
```

该命令会：

- 使用 `server/data/dev-demo.db`，不读取默认的 `travel.db`；
- 首次启动前清空这一个 Demo 数据库及其 WAL 文件；
- 启用简体中文、`Asia/Shanghai` 时区和本地开发 Cookie 设置；
- 启动原有的前端、后端与共享包开发进程。

希望保留上一次 Demo 数据时，使用：

```bash
npm run dev:demo
```

如需将 Demo 数据放在其他位置，可在运行前设置 `TREK_DEMO_DB_FILE`。路径相对仓库根目录解析，也可以使用绝对路径。`TREK_DEMO_LANGUAGE` 和 `TREK_DEMO_TZ` 可分别覆盖预览语言与时区；默认值为 `zh` 和 `Asia/Shanghai`。

## 中国适配安全基线

每次修改账号、协作、离线同步、地图 Provider 或数据模型后，至少运行：

```bash
npm run verify:cn-baseline
npm run build
```

基线覆盖：

- 登录、注册、MFA 与 Demo 登录；
- 服务端安全边界；
- WebSocket 非成员访问控制；
- 浏览器离线数据库的按用户隔离；
- 简体中文资源键完整性。

涉及具体业务模块时，还应运行该模块的单元、集成或端到端测试。合入 `main` 前以 GitHub Actions 结果为准。

## 凭据规则

- 地图、AI、邮件、OIDC 等密钥只写入未提交的 `.env` 或部署平台的 Secret；
- 示例配置只使用占位符，任何真实 Key 都不能进入源码、测试快照、日志或 PR 描述；
- SQLite 数据库、上传文件和备份不得提交到 Git；
- Demo 与正式实例必须使用不同数据库。

## 开发与合并顺序

1. 稳定基线与账号隔离；
2. 简体中文和中国默认配置；
3. 地点、路线、地图 Provider 抽象与坐标转换；
4. 高德地图 MVP；
5. 手机 PWA 和核心协作功能回归；
6. 国内订单导入、通知、节假日和中文 MCP。

功能从独立 `agent/*` 分支通过草稿 PR 合入。`main` 保持可部署，上游同步使用单独 PR，避免把业务改造与上游冲突处理混在一次提交中。
