# TREK 当前开发状态

最后更新：2026-07-23

## 当前工作

- 当前分支：`agent/amap-web-service`
- 基线分支：`agent/map-provider-abstraction`
- 对应基线：草稿 PR #5，提交 `4780fecd`
- 当前阶段：高德 Web 服务 MVP
- 当前 PR：草稿 PR #6

## 已完成到哪里

- PR #1：开发与安全基线
- PR #2：简体中文本地化
- PR #3：中国实例默认值与 Windows Demo 启动修复
- PR #4：项目归属清理
- PR #5：地图 Provider 抽象与 WGS-84/GCJ-02 边界
- 当前分支已实现高德 Provider 的第一版代码和单元测试：
  - POI 2.0 关键词搜索与有中心点时的周边搜索；
  - 输入提示；
  - POI 详情；
  - 逆地理编码；
  - Key 配置、平台类型错误、免费额度和上游故障的状态映射；
  - 高德 GCJ-02 请求/响应与 TREK WGS-84 模型之间的转换。

## 当前配置

源码启动时后端从 `server/.env` 读取本地配置：

```dotenv
TREK_REGION=cn
TREK_MAPS_PROVIDER=amap
AMAP_WEB_SERVICE_KEY=
TZ=Asia/Shanghai
COOKIE_SECURE=false
```

当前工作区已经创建该文件，但历史聊天中无法恢复 Key 的具体值，因此 `AMAP_WEB_SERVICE_KEY` 暂为空。填入的 Key 必须是高德控制台的“Web 服务 API”类型；JS API Key 将在底图阶段单独配置。

## 已验证

- 三端类型检查通过：`shared`、`server`、`client`
- 完整生产构建通过：`npm run build`
- 高德、地图 Service/Controller、现有地图服务与集成回归：服务端 215/215
- 坐标与地图共享契约：共享层 8/8
- 地点表单与 API 客户端回归：客户端 146/146
- 中国区基线：服务端 89/89、客户端离线数据库 21/21，中文键一致性与中文审计通过
- 本次服务端 TypeScript 文件 ESLint：0 error
- 项目归属检查：未发现已移除的上游募资或运行时链接

## 本阶段剩余工作

1. 在 `server/.env` 填入真实 Web 服务 Key；
2. 启动应用并实际验证搜索、补全、详情和逆地理编码；
3. 根据真实响应补充兼容性修正（如有）；
4. PR #6 验收后进入高德 JS API 底图阶段。

## 下一阶段入口

高德 Web 服务 PR 发布后，创建新的堆叠分支开发高德 JS API 底图。开始前必须先确认/准备：

- JS API Key；
- JS API 2.0 安全密钥；
- 浏览器域名白名单；
- WGS-84 业务坐标与 GCJ-02 地图显示坐标的双向边界。
