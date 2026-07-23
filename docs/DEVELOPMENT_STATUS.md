# TREK 当前开发状态

最后更新：2026-07-23

## 当前工作

- 当前版本：`3.2.2`
- 当前分支：`agent/v3.2.2`
- 基线分支：`agent/amap-web-service`
- 对应基线：草稿 PR #6，提交 `6bd635c`
- 当前阶段：高德 Web 服务真实验收与免费 Key 兼容
- 当前 PR：待发布

## 已完成到哪里

- PR #1：开发与安全基线
- PR #2：简体中文本地化
- PR #3：中国实例默认值与 Windows Demo 启动修复
- PR #4：项目归属清理
- PR #5：地图 Provider 抽象与 WGS-84/GCJ-02 边界
- PR #6：高德 Web 服务 Provider 第一版
- 当前 `3.2.2` 分支已完成真实服务验收与兼容修正：
  - POI 2.0 关键词搜索与有中心点时的周边搜索；
  - 输入提示；
  - POI 详情；
  - 逆地理编码；
  - 免费 Key 无 POI v5 权限时自动回退到 v3；
  - 兼容 v3 电话、评分、营业时间和图片字段；
  - 可重复运行的 `npm run verify:amap-live` 真实服务冒烟；
  - Key 配置、平台类型错误、免费额度和上游故障的状态映射；
  - 高德 GCJ-02 请求/响应与 TREK WGS-84 模型之间的转换。

## 当前配置

源码启动时后端从 `server/.env` 读取本地配置：

```dotenv
TREK_REGION=cn
TREK_MAPS_PROVIDER=amap
AMAP_WEB_SERVICE_KEY=<本地 Web 服务 Key>
TZ=Asia/Shanghai
COOKIE_SECURE=false
```

当前工作区的 `server/.env` 已填入用户提供的 Web 服务 Key，并保持 Git 忽略；真实值不进入提交、日志或 PR。JS API Key 将在底图阶段单独配置。

## 已验证

- 三端类型检查通过：`shared`、`server`、`client`
- 完整生产构建通过：`npm run build`
- 高德、地图 Service/Controller、现有地图服务与集成回归：服务端 215/215
- 坐标与地图共享契约：共享层 8/8
- 地点表单与 API 客户端回归：客户端 146/146
- 中国区基线：服务端 89/89、客户端离线数据库 21/21，中文键一致性与中文审计通过
- 本次服务端 TypeScript 文件 ESLint：0 error
- 项目归属检查：未发现已移除的上游募资或运行时链接
- 真实高德 Provider 冒烟通过：关键词搜索 20 条、自动补全 5 条、POI 详情和逆地理编码均成功
- 当前免费 Key 的 POI v5 返回 `10012`，Provider 已验证自动降级到成功的 POI v3
- 新增兼容回归后，地图 Provider/Service/Controller 单元测试 73/73 通过
- 服务端类型检查和共享包/服务端构建通过

## 当前剩余工作

1. 发布 `agent/v3.2.2` 草稿 PR；
2. 等待 GitHub Actions 结果；
3. 下一版本进入高德 JS API 底图阶段。

## 下一阶段入口

`3.2.2` 发布后，创建下一个 SemVer 分支开发高德 JS API 底图。开始前必须先确认/准备：

- JS API Key；
- JS API 2.0 安全密钥；
- 浏览器域名白名单；
- WGS-84 业务坐标与 GCJ-02 地图显示坐标的双向边界。
