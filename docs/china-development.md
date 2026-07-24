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

如需将 Demo 数据放在其他位置，可在运行前设置 `TREK_DEMO_DB_FILE`。路径相对仓库根目录解析，也可以使用绝对路径。`TREK_DEMO_REGION`、`TREK_DEMO_LANGUAGE` 和 `TREK_DEMO_TZ` 可分别覆盖预览区域、语言与时区；默认值为 `cn`、`zh` 和 `Asia/Shanghai`。

## 中国实例默认配置

部署时设置 `TREK_REGION=cn`，即可启用一组适合中国大陆自托管实例的默认值：简体中文优先、`Asia/Shanghai`、人民币、摄氏度、24 小时制，以及全国视角的地图中心。新建行程在用户和管理员都未另行设置时使用人民币。

```bash
TREK_REGION=cn
```

这些值均可通过环境变量逐项覆盖，包括 `DEFAULT_LANGUAGE_PRIORITY`、`DEFAULT_CURRENCY`、`DEFAULT_TEMPERATURE_UNIT`、`DEFAULT_DISTANCE_UNIT`、`DEFAULT_TIME_FORMAT`、`DEFAULT_MAP_LAT`、`DEFAULT_MAP_LNG`、`DEFAULT_MAP_ZOOM`、`DEFAULT_FX_FROM` 和 `DEFAULT_FX_TO`。无效值会在启动时告警并回退，不会导致实例使用越界坐标或非法货币代码。

`/api/config` 只向未登录客户端提供这些非敏感默认值。地图或路线服务的真实 Key 不属于该接口。源码开发使用 `server/.env`，部署环境使用平台 Secret 或环境变量。

## 地图 Provider 与坐标边界

TREK 的数据库、API 和前端业务模型统一使用 WGS-84。地图 Provider 通过服务端注册表选择；`global` 适配器保留原有 Google Places/OpenStreetMap 行为，`amap` 适配器提供高德关键词/周边搜索、输入提示、POI 详情和逆地理编码。

```bash
TREK_MAPS_PROVIDER=amap
AMAP_WEB_SERVICE_KEY=<高德 Web 服务 API Key>
```

Provider 如果原生使用 GCJ-02，只能在其 HTTP 请求和响应边界转换坐标：发出请求前由 WGS-84 转为 GCJ-02，返回地点后再转回 WGS-84。不得把 Provider 原始坐标直接写入行程或地点数据，否则切换底图、跨境旅行或更换 Provider 时会产生位置偏移。

这里必须使用高德控制台创建的“Web 服务 API”类型 Key。JS API Key 不能调用这些服务，传错类型时高德会返回 `USERKEY_PLAT_NOMATCH`，TREK 将其作为 Provider 配置错误返回。

部分免费 Web 服务 Key 可以调用 POI v3，但没有 POI 2.0 v5 权限。TREK 会优先请求 v5；收到 `10012 / INSUFFICIENT_PRIVILEGES` 时，搜索、周边搜索和详情自动降级到 v3，并兼容 v3 的电话、评分、营业时间和图片字段。

配置 Key 后可运行不打印 Key 的真实服务验证：

```bash
npm run verify:amap-live
```

该命令会构建共享包和服务端，然后通过实际 Provider 验证关键词搜索、自动补全、地点详情和逆地理编码。它会消耗少量高德 API 配额，只应在明确需要真实服务验收时运行。

## 国内路线 Provider

服务端路线接口统一为 `POST /api/maps/route`，请求和响应坐标均为 WGS-84。支持 `driving`、`walking`、`cycling` 和 `transit` 四种模式；高德 Provider 只在调用官方接口时转换为 GCJ-02，返回的路线几何立即转回 WGS-84。

```dotenv
TREK_ROUTING_PROVIDER=amap
```

如果未设置 `TREK_ROUTING_PROVIDER`，地图 Provider 为 `amap` 时路线也自动使用高德，否则使用 OSRM。高德路线优先调用路线规划 2.0 v5，权限不足时分别降级到驾车/步行/公交 v3 和骑行 v4。驾车与公交结果缓存 10 分钟，步行与骑行缓存 24 小时；相同请求会复用进行中的调用。

高德不可达、额度不足或配置错误时，驾车、步行和骑行由服务端降级到 FOSSGIS OSRM；客户端在 TREK 服务端本身不可达时还有一次同模式 OSRM 回退。公交不使用 OSRM，因为 OSRM 不提供公共交通规划，错误会明确返回给界面。

配置 Web 服务 Key 后可运行四模式真实验收：

```bash
npm run verify:amap-routing-live
```

该命令构建共享包和服务端，通过实际 `AmapRoutingProvider` 验证北京两点间的驾车、步行、骑行和公交距离、时长、分段及可绘制几何，输出不包含 Key。

## 高德 JS API 底图

高德底图使用独立的“Web 端（JS API）”Key 和安全密钥，不能复用 `AMAP_WEB_SERVICE_KEY`：

```dotenv
TREK_MAP_RENDERER=amap
AMAP_JS_API_KEY=<高德 JS API Key>
AMAP_JS_API_SECURITY_CODE=<高德 JS API 安全密钥>
```

`AMAP_JS_API_KEY` 是受域名白名单约束的浏览器公开 Key，会通过 `/api/config` 下发；`AMAP_JS_API_SECURITY_CODE` 永远不下发。浏览器把高德服务请求发到 TREK 同源地址 `/api/maps/amap-service/_AMapService`，服务端代理检查固定路径、移除调用方传入的 `jscode`，再附加安全密钥并转发到高德官方域名。

如果两项凭据中任意一项缺失，实例配置会报告具体缺失状态，地图自动回退 Leaflet。补齐两项后，用户可在地图设置里选择“高德地图 · AMap”。

高德画布使用 GCJ-02，但组件输入、点击输出、视口范围和 TREK 数据库仍统一使用 WGS-84。地点标记、路线与 POI 进入画布前转换为 GCJ-02；单击、右键、移动端长按和视口范围离开画布时转换回 WGS-84。

高德地图同样支持行程中的交通预订叠层。航班、火车、邮轮、驾车、公交、出租车、骑行、轮渡和公共交通的端点与路线仍以 WGS-84 存储，只在高德画布绘制前转换为 GCJ-02。预订关联的票据或二维码图片会进入按用户隔离的离线缓存；普通照片保持按需加载，视频不会自动缓存。

手机端全局状态条使用 `/api/health` 区分浏览器离线、TREK 服务不可达和代理认证拦截，并结合健康请求耗时、Network Information API 的 2G/slow-2G 与省流量信号提示弱网。浏览器不支持 Network Information API 时仍使用健康请求耗时判断，不影响正常联网。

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
- 简体中文资源键完整性，以及英文回退和未翻译界面文本审计。

涉及具体业务模块时，还应运行该模块的单元、集成或端到端测试。合入 `main` 前以 GitHub Actions 结果为准。

## 本地 `.env`

从仓库根目录运行 `npm run dev` 时，npm 会在 `server` 工作区启动后端，因此本地配置文件应放在：

```text
server/.env
```

最小中国区高德配置：

```dotenv
TREK_REGION=cn
TREK_MAPS_PROVIDER=amap
TREK_MAP_RENDERER=amap
TREK_ROUTING_PROVIDER=amap
AMAP_WEB_SERVICE_KEY=<你的 Web 服务 API Key>
AMAP_JS_API_KEY=<你的 JS API Key>
AMAP_JS_API_SECURITY_CODE=<你的 JS API 安全密钥>
TZ=Asia/Shanghai
COOKIE_SECURE=false
```

修改 Key 后重启后端进程即可生效。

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

功能从独立 `agent/vX.Y.Z` 分支通过草稿 PR 合入，分支版本与根包版本保持一致。`main` 保持可部署，上游同步使用单独 PR，避免把业务改造与上游冲突处理混在一次提交中。
