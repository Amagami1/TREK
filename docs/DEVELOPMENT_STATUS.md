# TREK 当前开发状态

最后更新：2026-07-23

## 当前工作

- 当前版本：`3.3.0`
- 当前分支：`agent/v3.3.0`
- 基线分支：`agent/v3.2.2`
- 对应基线：草稿 PR #7，提交 `17bfc35`
- 当前阶段：高德 JS API 底图实现与凭据验收
- 当前 PR：草稿 PR #8

## 已完成到哪里

- PR #1：开发与安全基线
- PR #2：简体中文本地化
- PR #3：中国实例默认值与 Windows Demo 启动修复
- PR #4：项目归属清理
- PR #5：地图 Provider 抽象与 WGS-84/GCJ-02 边界
- PR #6：高德 Web 服务 Provider 第一版
- `3.2.2` 已完成高德 Web 服务真实验收与免费 Key v3 自动降级。
- 当前 `3.3.0` 分支已完成高德 JS API 底图代码：
  - 高德 JS API 2.0 Loader 与按需加载；
  - 行程地点、POI、当前路线和导入路线几何绘制；
  - 地图视口、单击、右键和移动端长按选点；
  - WGS-84 业务坐标与 GCJ-02 显示坐标双向转换；
  - 用户可在地图设置中选择高德，并查看实例配置状态及底图预览；
  - JS API Key 仅作为公开浏览器 Key 下发，安全密钥只保留在服务端；
  - 同源安全代理固定转发到高德官方域名，过滤调用方提供的 `jscode`，限制路径、超时与错误输出；
  - JS 凭据缺失时自动回退 Leaflet，不显示空白地图；
  - 修复公开实例配置晚于用户设置返回时丢失底图能力信息的竞态。

## 当前配置

源码启动时后端从 `server/.env` 读取本地配置：

```dotenv
TREK_REGION=cn
TREK_MAPS_PROVIDER=amap
TREK_MAP_RENDERER=amap
AMAP_WEB_SERVICE_KEY=<本地 Web 服务 Key>
AMAP_JS_API_KEY=<本地 JS API Key，待填>
AMAP_JS_API_SECURITY_CODE=<本地 JS API 安全密钥，待填>
TZ=Asia/Shanghai
COOKIE_SECURE=false
```

当前工作区的 `server/.env` 已填入用户提供的 Web 服务 Key，并保持 Git 忽略；真实值不进入提交、日志或 PR。JS API Key 和安全密钥槽位已建立，但现有 Web 服务 Key 不能替代它们。

## 已验证

- 三端类型检查已通过：`shared`、`server`、`client`。
- 高德 Loader/坐标/底图/自动选择与设置状态定向回归通过。
- 实例配置、安全代理、地图 Controller/Service 定向回归通过。
- `/api/config` 不下发 JS API 安全密钥的端到端回归通过。
- 高德新增与地图回归：共享层 3/3、客户端 31/31、服务端 70/70。
- 完整生产构建通过；高德底图独立为按需加载块，不进入默认 Leaflet 首屏。
- 中国区基线通过：服务端 89/89、客户端离线数据库 21/21，中文键一致性与中文审计通过。
- 项目归属检查通过，未发现已移除的上游募资或运行时链接。
- 真实高德 Web 服务冒烟通过：关键词搜索 20 条、自动补全 5 条、POI 详情评分 4.9、逆地理编码成功。
- 变更文件格式检查与定向 ESLint 通过。

## 当前剩余工作

1. 补充高德控制台的 JS API Key、安全密钥和浏览器域名白名单；
2. 使用真实浏览器验证底图、地点标记、路线、选点与坐标无偏移；
3. 验收通过后进入国内路线规划，并补齐预订/交通叠层和移动端定位。

## 下一阶段入口

在本地 `server/.env` 填入 `AMAP_JS_API_KEY` 和 `AMAP_JS_API_SECURITY_CODE`，并在高德控制台把实际访问域名加入白名单。启动后在地图设置选择“高德地图 · AMap”，完成浏览器实测；不要把 Web 服务 Key 填到 JS API Key 槽位。
