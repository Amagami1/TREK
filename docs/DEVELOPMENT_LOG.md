# TREK 个人化改造变更日志

此文件记录个人化改造的决策与验证，不替代上游版本发布日志。新记录按时间倒序追加，并与对应代码放在同一次提交中。

## 2026-07-25 — v3.6.0 高德交通叠层与旅中弱网/离线

目标：

- 让高德底图补齐其他地图已有的交通预订可视化和详情入口。
- 在手机网络仍显示在线、但 TREK 服务不可达或链路很慢时给出准确状态。
- 让与预订关联的票据和二维码图片可以在断网后继续查看。

已改动：

- 已发布草稿 PR #11，分支为 `agent/v3.6.0`，基线为 PR #10。
- 高德地图新增航班、火车、邮轮、汽车、公交、出租车、骑行、轮渡、公共交通和其他交通叠层。
- 交通预订遵循侧栏可见开关；公共交通跟随日路线开关，端点可打开预订详情。
- 道路类优先使用现有实时路线几何，公共交通绘制保存的步行/乘车分段，跨境类型使用大圆线，其余失败时回退端点直线。
- 预订端点图标支持可选站点标签；所有线和标记都在高德画布边界从 WGS-84 转为 GCJ-02。
- 健康探测新增可订阅快照，记录服务状态、请求耗时和连接质量；2G、slow-2G、省流量模式或健康请求超过 1 秒时标记弱网。
- 全局状态条区分浏览器离线、服务不可达、边缘代理认证、弱网、同步失败和冲突。
- 离线同步缓存预订关联的图片票据/二维码；普通旅行照片保持按需加载，所有视频继续排除。
- 22 个语言包同步新增三种连接状态提示；根包、三端工作区和 Helm Chart 升级到 `3.6.0`。

验证：

- 三端 TypeScript 类型检查通过。
- 高德预订叠层、连接状态和票据缓存定向回归 34/34 通过。
- 地图三渲染器、自动选择、完整行程规划页和离线数据库扩展回归 119/119 通过。
- 语言文件/键严格一致，简体中文审计通过；变更文件 ESLint 为 0 错误。
- 项目归属检查通过。
- 完整生产构建通过，PWA 生成 114 个预缓存条目；高德地图保持独立按需块。
- 中国区基线通过：服务端 89/89、客户端离线数据库 23/23。
- 真实高德地点服务复验通过：搜索 20 条、补全 5 条、故宫评分 4.9、逆地理成功。
- 本轮高德路线复验受运行环境出口抖动影响，有限重试均返回无业务错误码的 502/超时；v3.5.0 的四模式真实结果与本轮路线单元/集成回归继续有效，本次未把环境失败误记为通过。

实际执行：

```bash
npm run typecheck --workspace=shared
npm run typecheck --workspace=server
npm run typecheck --workspace=client
npm run test --workspace=client -- src/components/Map/MapViewAmap.test.tsx src/components/Map/reservationsAmap.test.ts src/components/Layout/OfflineBanner.test.tsx tests/unit/sync/connectivity.test.ts tests/unit/sync/tripSyncManager.test.ts
npm run test --workspace=client -- src/components/Map/MapView.test.tsx src/components/Map/MapViewAmap.test.tsx src/components/Map/MapViewAuto.test.tsx src/components/Map/MapViewGL.test.tsx src/components/Map/reservationsMapbox.test.ts src/pages/TripPlannerPage.test.tsx tests/unit/db/offlineDb.test.ts
npm run i18n:parity:strict --workspace=shared
npm run i18n:zh-audit --workspace=shared
npm run check:identity
npm run build
npm run verify:cn-baseline
npm run verify:amap-live
```

下一步：

- 使用 Android/iOS 真机验证弱网、TREK 服务中断、票据/二维码离线查看和交通叠层触控。
- 补充 JS API Key、安全密钥和域名白名单后完成高德浏览器真实验收。
- 继续扩展旅中离线数据，并在手机端核心路径完成后进入个人品牌与视觉系统阶段。

## 2026-07-25 — v3.5.0 手机端与 PWA 首轮核心路径

目标：

- 让行程规划的高频入口在手机上单手可达，同时保留地图上下文。
- 补齐高德底图实时定位，并让路线在 PWA 重启或断网后继续可用。
- 提供可发现的安装入口和可靠的浏览器/iOS 安装状态说明。

已改动：

- 已发布草稿 PR #10，分支为 `agent/v3.5.0`，基线为 PR #9。
- 手机端计划/地点入口移至底部停靠栏，避开右侧地图定位按钮。
- 新增通用 `MobileBottomSheet`：保留部分地图、支持滑动下拉、遮罩点击、Escape、焦点恢复和安全区。
- 计划/地点可在面板内直接切换，关键触控目标不小于 44 px。
- 高德地图补齐实时位置标记、精度圈、航向、首次定位和持续跟随，并在画布边界完成 WGS-84/GCJ-02 转换。
- 新增 IndexedDB v5 路线缓存；按用户隔离并限制 200 条，联网新鲜期按模式区分，断网最多使用 30 天快照。
- 持久路线使用共享契约重新校验，损坏快照会被自动删除；内存缓存与持久缓存均可显式清理。
- 设置页新增 PWA 安装卡片，支持 `beforeinstallprompt`、`appinstalled`、iOS 主屏幕指引和独立模式检测。
- 22 个语言包同步新增安装相关键；根包、三端工作区和 Helm Chart 升级到 `3.5.0`。

验证：

- 三端 TypeScript 类型检查通过。
- 移动/PWA 定向回归通过：底部面板、PWA 安装、高德定位、路线缓存、离线数据库和行程规划页共 109 项。
- 语言文件/键严格一致，简体中文审计通过；变更文件 ESLint 为 0 错误。
- 完整生产构建通过，PWA 生成 88 个预缓存条目；高德地图继续作为独立按需块。
- 中国区基线通过：服务端 89/89、客户端离线数据库 23/23，中文键一致性与中文审计通过。
- 项目归属检查通过；真实高德地点服务复验为搜索 20 条、补全 5 条、故宫评分 4.9、逆地理成功。
- 真实高德路线复验通过：驾车 4551 m / 1277 s、步行 4849 m / 3879 s、骑行 4767 m / 1754 s、公交 6848 m / 4383 s，均返回 WGS-84 可绘制几何。

实际执行：

```bash
npm run typecheck --workspace=shared
npm run typecheck --workspace=server
npm run typecheck --workspace=client
npm run test --workspace=client -- src/components/shared/MobileBottomSheet.test.tsx src/components/Settings/PwaInstallCard.test.tsx src/components/Map/MapViewAmap.test.tsx src/components/Map/RouteCalculator.test.ts tests/unit/db/offlineDb.test.ts src/pages/TripPlannerPage.test.tsx
npm run i18n:parity:strict --workspace=shared
npm run i18n:zh-audit --workspace=shared
npm run build
npm run verify:cn-baseline
npm run check:identity
npm run verify:amap-live
npm run verify:amap-routing-live
```

下一步：

- 使用 Android/iOS 真机验收安装、底部安全区、滑动面板和定位权限。
- 补齐高德底图预订/交通叠层、弱网状态提示及更多旅中离线数据。
- 补充 JS API Key、安全密钥和域名白名单后完成高德浏览器真实验收。

## 2026-07-24 — v3.4.0 国内路线规划

目标：

- 使用服务端 Provider 为中国大陆行程提供驾车、步行、骑行与公交路线。
- 保持 TREK 的 WGS-84 数据边界，在高德请求/响应处集中完成 GCJ-02 转换。
- 提供缓存、额度处理和可控回退，避免浏览器直接依赖单一外部路线服务。

已改动：

- 已发布草稿 PR #9，分支为 `agent/v3.4.0`，基线为 PR #8。
- 新增共享路线契约、服务端 `POST /api/maps/route`、路线 Provider 接口与注册表。
- 新增高德路线 Provider：覆盖路线规划 2.0 v5，权限不足时降级到驾车/步行/公交 v3 与骑行 v4。
- 公交路线通过逆地理编码解析起终点城市编码，并按步行、公交、铁路和出租车顺序合并几何。
- 多途经点拆分为并行分段请求，再聚合距离、时长、分段和无重复接点的路线几何。
- 驾车/公交采用 10 分钟缓存，步行/骑行采用 24 小时缓存；相同并发请求复用 Promise，失败不污染缓存。
- 新增 OSRM Provider；高德额度、配置或上游故障时，非公交模式服务端回退到 FOSSGIS 对应 car/foot/bike 服务。
- 客户端改为优先调用 TREK 路线 API，服务端不可达时保留同模式 OSRM 回退；公交错误不伪装为驾车路线。
- 行程规划路线工具增加驾车、步行、骑行、公交四种模式，连接器使用对应图标与 Provider 时长。
- 新增 `npm run verify:amap-routing-live`，真实验证四种模式且不输出 Key。
- 根包、客户端、服务端、共享包和 Helm Chart 升级到 `3.4.0`。

验证：

- 真实高德四模式最终冒烟通过：驾车 4551 m / 1165 s、步行 4849 m / 3879 s、骑行 4767 m / 1754 s、公交 6512 m / 2945 s；均返回单段数据和 WGS-84 可绘制几何。
- 共享路线契约、服务端高德/OSRM/注册表/Service/Controller 与客户端路线/API 定向回归通过：共享层 7/7、服务端 77/77、客户端 237/237。
- 三端 TypeScript 类型检查通过。
- 完整生产构建和中国区基线通过；基线包含服务端 89/89、客户端离线隔离 21/21、中文键一致性与中文审计。
- 变更文件 ESLint 无错误，项目归属检查通过，差异与已跟踪文件中未发现本地高德 Key。
- 真实地点服务复验通过：搜索 20 条、自动补全 5 条、故宫详情评分 4.9、逆地理编码成功。

实际执行：

```bash
npm run test --workspace=shared -- src/maps/maps.schema.spec.ts
npm run test --workspace=server -- tests/unit/nest/amap-routing.provider.test.ts tests/unit/nest/osrm-routing.provider.test.ts tests/unit/nest/routing-provider.registry.test.ts tests/unit/nest/maps.service.test.ts tests/unit/nest/maps.controller.test.ts
npm run test --workspace=client -- src/components/Map/RouteCalculator.test.ts tests/integration/api/client.test.ts
npm run typecheck --workspace=shared
npm run typecheck --workspace=server
npm run typecheck --workspace=client
npm run build
npm run verify:cn-baseline
npm run check:identity
npm run verify:amap-live
npm run verify:amap-routing-live
```

下一步：

- 补齐高德 JS API Key、安全密钥和域名白名单，完成 v3.3.0 底图真实浏览器验收。
- 进入手机端与 PWA 阶段，优先处理窄屏路线工具、触控、弱网和离线核心路径。

## 2026-07-23 — v3.3.0 高德 JS API 底图

目标：

- 接入高德 JS API 2.0 底图，并保持 TREK 的 WGS-84 数据模型不变。
- 将 JS API 安全密钥留在服务端，不在公开配置、浏览器代码、日志或提交中暴露。
- 凭据不完整时保留可用的 Leaflet 回退，并让配置状态可见。

已改动：

- 已发布草稿 PR #8，分支为 `agent/v3.3.0`，基线为 PR #7。
- 新增高德 JS API Loader、地图渲染器及自动选择逻辑。
- 支持行程地点、POI、路线与导入路线几何、视口回调、单击、右键和移动端长按选点。
- 所有进入高德画布的 WGS-84 坐标转换为 GCJ-02，所有地图交互坐标转换回 WGS-84。
- 新增同源 `_AMapService` 安全代理：仅允许高德 v3/v4/v5 服务路径，固定官方上游，覆盖调用方 `jscode`，并设置超时及无敏感信息错误。
- 公共实例配置新增底图渲染器、配置状态、浏览器 Key 和同源代理地址；安全密钥不进入响应。
- 地图设置新增高德 Provider、配置状态和预览；缺少 JS API Key 或安全密钥时自动使用 Leaflet。
- 高德渲染器和官方 Loader 作为独立前端块按需加载，不增加默认 Leaflet 首屏负担。
- 修复公共实例配置晚于已登录用户设置返回时底图能力配置丢失的竞态。
- 修复完整 Nest 启动时安全代理构造参数缺少运行时注入类型的问题。
- 新增 `@amap/amap-jsapi-loader` 与类型定义，根包、三端工作区和 Helm Chart 升级到 `3.3.0`。
- 本地 `server/.env` 保留现有 Web 服务 Key，并新增未填写的 JS API Key/安全密钥槽位；该文件继续由 Git 忽略。

验证：

- 三端 TypeScript 类型检查通过。
- 高德 Loader、坐标、地图、自动选择、实例配置、安全代理和 Controller 定向回归通过：共享层 3/3、客户端 31/31、服务端 70/70。
- `/api/config` 端到端测试确认不返回安全密钥。
- 完整生产构建通过，高德底图生成独立按需加载块。
- 中国区基线通过：服务端 89/89、客户端离线数据库 21/21，中文键一致性与中文审计通过。
- 项目归属检查通过。
- 真实高德 Web 服务冒烟通过：关键词搜索 20 条、自动补全 5 条、POI 详情评分 4.9、逆地理编码成功。
- 变更文件格式检查与定向 ESLint 通过。

实际执行：

```bash
npm run typecheck --workspace=shared
npm run typecheck --workspace=client
npm run typecheck --workspace=server
npm run test --workspace=shared -- src/config/config.schema.spec.ts
npm run test --workspace=client -- src/components/Map/amapCoordinates.test.ts src/components/Map/amapLoader.test.ts src/components/Map/MapViewAmap.test.tsx src/components/Map/MapViewAuto.test.tsx tests/unit/stores/settingsStore.test.ts
npm run test --workspace=server -- tests/e2e/config.e2e.test.ts tests/unit/config/instanceDefaults.test.ts tests/unit/nest/amap-security-proxy.service.test.ts tests/unit/nest/maps.controller.test.ts tests/unit/nest/maps.service.test.ts
npm run verify:cn-baseline
npm run check:identity
npm run verify:amap-live
npm run build
```

待验收：

- 当前只有 Web 服务 Key；需在高德控制台另建 JS API Key与安全密钥，并配置实际域名白名单。
- 使用真实浏览器验证中国大陆底图加载、标记、路线、选点和坐标无偏移后，才能把路线图阶段 5 标为完全完成。

下一步：

- 优先完成真实 JS API 凭据验收；随后接入国内驾车、步行、骑行与公交路线规划。
- 补齐高德底图上的预订/交通叠层和移动端定位体验。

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
