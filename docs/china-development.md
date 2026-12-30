# 中国区配置与本地预览

在未提交的 server/.env 或部署平台环境变量中设置以下项目。

    TREK_REGION=cn
    AMAP_API_KEY=<高德 Web 服务 Key>

中国区默认使用简体中文、北京时间、人民币、摄氏度、公制、24 小时制和高德 Leaflet 底图。
用户与管理员已保存的设置优先。AMAP_API_KEY 优先于旧版 AMAP_WEB_SERVICE_KEY。
新版沿用上游的 Web 服务 Key 解析、可选签名和坐标转换。

配置高德 Key 后，日程及单段路线菜单增加高德驾车、步行、骑行和公交。前三种模式失败时
回到上游同模式引擎。高德公交失败时，仍可从上游公交入口另行搜索。

运行 npm ci 后用 npm run dev:demo 启动预览。该命令复用 server/.dev-demo/saved。
用 npm run dev:demo:reset 启动新的空白预览，原预览保留。数据库、上传和密钥文件与正式数据分开。
API 绑定本机，默认端口 3001，可通过 TREK_DEMO_API_PORT 修改。
