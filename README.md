# 玄枢 · Xuanshu

紫微斗数与子平八字共用一份出生资料。先看盘面，再按需要查询命例、查阅典籍或提问。排盘和本地资料检索不依赖外部模型。

**维护仓库：[lgch3136/xuanshu](https://github.com/lgch3136/xuanshu) · 默认分支：`main`。** 旧目录名 `ziwei-doushu` 仅为本地兼容，不代表另一个发布项目。

## 本机使用

建议使用 Node.js 24，最低支持 Node.js 22.13。需要 npm 和 Git。

```bash
git clone https://github.com/lgch3136/xuanshu.git
cd xuanshu
npm ci
npm run dev -- --hostname 127.0.0.1
```

打开 [本机首页](http://localhost:3000)，在终端按 `Ctrl+C` 停止。若 3000 端口已占用，以终端给出的地址为准。没有配置模型也可查看紫微、四柱、岁运、古籍与公开命例。

### 日常开关

macOS 可用[玄枢本地版](scripts/mac/README.md)，打开后启动服务并进入网页，退出时停止服务。也可用以下命令，**不要和前台开发服务同时占用一个端口**：

```bash
LAN_HOST=127.0.0.1 npm run lan:on
npm run lan:status
npm run lan:off
```

不指定 `LAN_HOST` 时开关默认监听所有网卡，适用于可信局域网。可用 `LAN_PORT` 指定端口。桌面开关的“复制手机地址”和命令 `npm run --silent lan:share` 会提供带访问凭据的地址，仅给自己的可信设备使用，不要发布链接、截图或日志。

## 看盘与解读

| 入口 | 用法 |
| --- | --- |
| 工作台 | 输入公历日期和时间、时辰或时辰不详。姓名、地点可选，可关闭最近命盘记录。 |
| 紫微 | 点击宫位或星曜查看关联；选择大限、流年、月、日、时或多层合参。选择本身不发起解读。 |
| 八字 | 四柱与可选辅助柱联看。切换岁运后保留原有对话，后续问题使用新时刻的盘面。 |
| 合盘 | 核对双方资料并选择主题，围绕沟通和分工提问。 |
| 命例、典籍 | 从公开资料查找相似命例；留意时间精度、文献版本和编校状态。 |

在解读栏选择模型与可用的思考强度。配置仅放在服务端环境或未跟踪的 `.env.local`，参见 [.env.example](.env.example)。修改后重启服务。

- **GPT**：本机安装并登录 Codex CLI 后，通过桌面开关或 `npm run --silent lan:url` 输出的本机授权地址进入。模型和思考强度按已登录账户返回的列表展示；不需要填写 OpenAI API key。普通 `npm run dev` 不会自动授权。切勿将本机 Codex 登录态放到公开服务器。
- **DeepSeek**：配置 `AI_PROVIDER=deepseek` 和 `DEEPSEEK_API_KEY`，默认使用 `deepseek-flash`。按 [2026-12-14 官方公告](https://api-docs.deepseek.com/zh-cn/news/news261214/)，该滚动别名对应 V4.1 Flash 1214，无需在模型 ID 后拼接日期。版本标注依据公告，并非固定快照；自定义网关不推定版本。公开部署只提供配置的型号；本机授权后可选的型号以菜单为准。调用可能产生费用。
- **本地核对（非 AI）**：可选 `AI_ALLOW_LOCAL_FALLBACK=1`，按已计算盘面生成规则说明。这里的“本地”指本站服务进程。明确选择 AI 型号后若调用失败，会提示重试，不会将本地内容伪装成模型输出。

分享窗口默认不带姓名，但日期、时刻、地点等仍可能识别个人。地址栏和访问日志可能包含排盘参数。模型提问会发送必要的盘面摘要和对话，请勿输入敏感资料。详见[隐私说明](app/privacy/page.tsx)和[排盘口径](app/methodology/page.tsx)。传统术数仅供文化研读，不替代专业意见或现实决策。

## 验证与发布

```bash
npm run typecheck
npm test
npm run build
npm start -- --hostname 127.0.0.1
```

生产运行需要 Node.js 服务，不是静态导出。公开部署应设置 `NEXT_PUBLIC_SITE_URL`，使用受信任的 HTTPS 反向代理，独立管理模型用量和访问权限。不要启用本机开关、协同预览或商业化预览。账户、会员、支付与管理功能属于[设计及只读预览](docs/commercialization-architecture.md)，没有可收款的支付链路。

维护者平时可用 `npm run repo:check` 离线核对。发布前先检查远端地址，执行 `git fetch origin main`，再用 `npm run repo:check -- --remote` 通过已登录的 GitHub CLI 只读核验仓库编号、归属、默认分支、公开状态、推送权限和主分支基线。仍须人工审查待发布的差异、文件和历史。仓库标识见 [AGENTS.md](AGENTS.md)。这些检查仅适用于本项目维护者；开发自己的 fork 不需要更改远端地址。

## 来源与许可

沿用原紫微项目的 [MIT 许可证](LICENSE) 与版权声明。紫微与历法计算分别使用 iztro 和 lunar-javascript；霞鹜文楷随附[字体许可](public/fonts/lxgw-wenkai/OFL.txt)。历史资料不代表已经逐条校勘的引文，命例、典籍请以对应条目标注的来源和使用边界为准。
