# linux.do 开源推荐 · 发帖稿

> 用法：把下面「正文」整段粘进 linux.do 编辑器，图片单独上传后替换占位。
> 需要你补的只有两处：`https://github.com/chenxuyaun/dread-archive`，以及确认图注。
> 标题给了三个备选，选一个。

---

## 标题（三选一）

1. **歧路档案：一个零依赖的恐怖副本生成器（Node 22 + SQLite，可自部署）**
2. **用 Node 内置 SQLite 写了个恐怖副本生成站：生成 → 配图 → 试玩 → 回放 → 分享**
3. **歧路档案：把"规则怪谈"做成能真的玩输的解谜**

推荐第 1 个：一眼知道是什么、技术栈、能自部署。

---

## 正文

大家好，分享一个自己写的小站：**歧路档案**（The Dread Archive）。

它做一件事：你选几个参数（维度 / 难度 / 地点 / 恐惧源 / 任务 / 风格），它生成一份"恐怖副本"——
不是一段故事，而是一份**可执行的档案**：入场须知、异常机制、隐藏真相、怪物、关键抉择、多个结局、副本遗产与代价。

生成完可以直接配图、试玩、存进档案库、生成分享链接给别人看。

**在线体验：https://horror.yuncai.site**

支持 linux.do 登录，也可以游客直接玩（游客数据按浏览器隔离，7 天后清理）。

---

### 截图

> 依次上传这四张，替换下面路径

1. `docs/screenshots/live-desktop.png` —— 工作台：左边填参数，右边实时预览
2. `docs/screenshots/live-console.png` —— 生成时的"构造过程"（SSE 流式）
3. `docs/screenshots/live-play-choice.png` —— 试玩：三条资源 + 抉择回合
4. `docs/screenshots/live-share.png` —— 分享出去的只读页面

---

### 能做什么

- **生成**：接 OpenAI 兼容接口，一次 60–170 秒。生成过程逐条推流到页面，不是干等一个转圈。
- **配图**：场景图 + 每个怪物一张，走独立的生图通道。不满意可以**只重画那一张**。
- **试玩**：理智 / 时间 / 线索三条资源互相拉扯，选错真的会输，不是点着看故事。
- **对局记录 + 回放**：每局（包括失败）都会记下选择序列，能原样重放。
- **编辑**：生成完可以逐字段改，改完仍会过一遍校验。
- **分享**：生成只读链接，陌生人能看能看图，但改不了也删不了。
- **账号隔离**：所有副本按 `user_id` 隔离，游客也有一套隐藏账号。

---

### 技术上几个我觉得值得一提的点

**1. 零运行时依赖**

服务端是一个 `server.mjs`，只用 Node 22 内置模块：`node:http`、`node:sqlite`、`node:crypto`。没有 Express，没有 better-sqlite3，`npm install` 是空的。

前端也是原生 HTML/CSS/JS，没有框架、没有构建链（只有一个把 `src/` 拷进 `dist/` 的 20 行脚本）。

**2. 数据库备份：不能直接 cp**

SQLite 开着 WAL。线上实测：`dread.db` 只有 4 KB，真正的数据在 914 KB 的 `dread.db-wal` 里。
**直接 `cp dread.db` 会得到一个"看起来正常、实际丢数据"的库。**

所以备份用 `VACUUM INTO`——它会读出完整内容（含 WAL）写成一个自洽的新库，然后校验 `integrity_check` 和行数。

**3. 额度必须落库**

第一版把每日额度放在进程内存里。结果每次部署重启，额度就归零——等于可以无限刷。
现在落在 `usage_daily(day, scope, actor, used)`，重启不丢。每 IP 每小时的闸门故意仍留内存（本来就是短窗口）。

**4. 试玩引擎是纯函数、没有随机数**

`createRun / applyChoice` 都是纯函数，同样的选择序列必然得到同样的结局。
这样带来两个好处：可以单测规则，以及**对局记录只存选择序列就能原样回放**（几十字节，不需要每回合快照）。

**5. 部署不会掐断正在生成的请求**

生成一次要 1–3 分钟。服务端收到 SIGTERM 会停止接新请求、等手上的生成做完；配合 systemd 的 `TimeoutStopSec=330`，部署时用户不会看到 502。

---

### 踩过的坑（都是线上真踩的）

- **`entities` 字段**：校验器要求必须有两个怪物，但提示词的 JSON schema 里漏写了 `entities`——于是每一次真实生成都失败。单测用 mock 数据，永远发现不了。
- **生图全超时**：HTTP 客户端超时写死 20 秒，而生图要 30–60 秒。后来改成按调用传超时。
- **`.mjs` 的 MIME**：动态 `import()` 加载试玩引擎，浏览器一直不执行。原因是静态服务没声明 `.mjs`，返回 `application/octet-stream` + `nosniff`，浏览器直接拒绝。本地用 Node 直接 import 文件，永远测不出来。
- **路由顺序**：`DELETE /api/cases/<key>/share` 被"删除副本"那条路由抢先匹配，把 `"<key>/share"` 整串当成 caseKey 去删了。

---

### 部署

一台 1C1G 的机器足够。要求 Node 22（`node:sqlite` 是 22 才有的）。

```bash
git clone https://github.com/chenxuyaun/dread-archive && cd dread-archive
cp .env.example .env   # 填 LLM_* 和 IMAGE_*
npm run build
node --env-file=.env server/server.mjs
```

生产用的是 systemd + nginx 反代。有两个必须注意的点：

- `ProtectSystem=strict` 下要给数据目录开写权限，否则 SQLite 会报 `unable to open database file`；
- 流式接口（SSE）要在 nginx 里关掉 `proxy_buffering`，否则"构造过程"会憋到最后一次性吐出来。

---

### 开源与后续

AGPL-3.0。仓库：https://github.com/chenxuyaun/dread-archive

测试目前 **491 项**，分 15 个套件（单元 / 集成 / 流式 / 浏览器端 / 生图重试 / 备份 / 账号 / 分享 / 试玩规则 / 对局记录 / 优雅退出）。

已知没做的：可玩模式还只有一套数值、对局记录还没有跨用户统计、分享链接不能设密码和有效期。

用 AI 生成内容会花上游额度，在线站有每日上限；自部署的话费用看你自己的通道。

欢迎拍砖，尤其是试玩的数值设计——那部分我自己玩不出客观感受。

---

## 短版（如果嫌长，发这个）

> 写了个恐怖副本生成器：选参数生成一份"可执行的档案"（入场须知 / 异常机制 / 隐藏真相 / 怪物 / 多结局），
> 能配图、能试玩、能存档案库、能生成只读分享链接。
>
> 在线：https://horror.yuncai.site
> 技术上是零依赖 Node 22 单文件服务 + 内置 SQLite，前端原生三件套。
> 自认为有意思的地方：WAL 下用 `VACUUM INTO` 做一致性备份、试玩引擎做成无随机数的纯函数所以对局只存选择序列就能回放。
>
> AGPL-3.0，仓库：https://github.com/chenxuyaun/dread-archive，491 项测试。


