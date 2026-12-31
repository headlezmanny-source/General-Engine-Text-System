# GETS Phase 003 · ANIMA 工程交接

**0.3.0-rc.1 可进入草稿评审。** [仓库](https://github.com/headlezmanny-source/General-Engine-Text-System) · [Draft #3](https://github.com/headlezmanny-source/General-Engine-Text-System/pull/3) · [前置 #2](https://github.com/headlezmanny-source/General-Engine-Text-System/pull/2) · [前置 #1](https://github.com/headlezmanny-source/General-Engine-Text-System/pull/1)

分支 phase/003-anima 从 phase/002-foundation 的 3b64e431bc86fce8e666f7654efe9c6e01249961 分出。[计划](../../docs/ANIMA_PLAN.md)在 d15cf8a 提交，先于实现。最终 Core 位于 35776f4，离线播放器干净验证版本为 90affe7。PR 页面显示最新证据和报告提交。未合并、发布、打标签或修改许可。Windows 和 Android 物理设备均为 **NOT RUN**。

## 验收范围

|工作包|结果和证据|当前边界|
|---|---|---|
|A|[复验与性能报告](PERFORMANCE.md)覆盖选择、分配、GC、存档和基准。新规则仅用于 v3|资格覆盖有条件，原有 v2 保持前缀语义，JSON 解析仍同步|
|B–D|[编译器](../../packages/core/nexus.ts)支持整数、布尔、枚举、文本、引用、标签。具名个体和按种子生成的群体共存，档案关联地点、物品、装备、隶属与特质|单档案覆盖。只有投影为整数的字段参与热路径运算。生成重试适用于属性条件，图约束冲突会拒绝整个世界|
|E–F|[北港基础包](../../games/anima/base.json)定义创建、地点、个体、批次、起始关系、装备、定时到达与角色事件。先建端点再建立关系，候选世界完全通过才交接|创建在新开局完成。预演期间角色已经存在。后续 spawn 使用原型默认值|
|G–H|[运行时](../../packages/core/foundation.ts)支持固定、创建、接管、多人小队和观察。自动与手动共享启动、完成重验和事务日志。可撤销、交接和恢复待办|每个主体最多一个在途动作，回应是完成时的条件计算。没有多轮谈判或持久对话历史|
|I–K|[契约](../../docs/NEXUS.md)、[ADR](../../decisions/0005-anima.md)、[模块文件](../../games/anima/modules)与[100 条实验轨迹](pairs.json)覆盖依赖、命名空间、预算、规则、事件和可移除组合|沿用已知查询与效用机制。没有任意查询注册、可执行插件或私有模块堆。统计包含模块定义用量、按动作计数和全局执行指标，尚无逐模块 CPU 配额|
|L|[资格认证](../../games/anima/modules/academy.json)和[挑战测试](../../tests/academy.test.mjs)通过|一次同一开发者的独立内容试验，尚需外部作者复验|
|M|[LAB](../../packages/lab/cli.mjs)、[机器模式](../../schemas)、[AI 摘要](../../docs/AI_AUTHORING.md)和[离线表单](../../packages/player/main.mjs)|未做 Studio、终端或原生交付。[展示待办](../../docs/PRESENTATION_BACKLOG.md)保持原文|

### 直接体验

下载构建出的 dist/index.html，在浏览器本地打开。切换至「北港 · 奇幻」，展开「创建角色」，将学派选为「雾」，输入誓言，技能设为 3、MP 设为 5，正好 8 点。选择 port.resident 开始，点亮浮灯耗 2 MP。现代包只引入现代字段和协作，学历、资产和职业可配置，没有 MP。异闻包用 SANITY 影响解读旧档的效用。议事厅使用抽象挑战、政策、服务和协作。人物没有生存豁免。

以下命令直接在仓库根执行。示例角色 ID 9 由这份内容的初始化顺序产生，通用调用者用 resolve 和 controllers 查询。创建会开启新局。第一次读回用同一份内容。

```sh
out=$(mktemp -d)
lab() { node packages/lab/cli.mjs "$@"; }
g=games/anima/fantasy.json
lab form "$g"
echo '{"name":"雾灯","values":{"port.skill":3,"magic.mp":5,"magic.school":"雾","magic.vow":"归航"}}' > "$out/entry.json"
lab create "$g" --answers "$out/entry.json" --save "$out/start.json"
lab controllers "$g" --load "$out/start.json"
lab interactions "$g" --load "$out/start.json" --actor 9
lab run "$g" --load "$out/start.json" --intent 9=magic.glow --days 1 --save "$out/day.json"
lab inspect "$g" --load "$out/day.json" --actor 9
lab compose games/anima/base.json games/anima/modules/academy.json --save "$out/campus.json"
lab capabilities "$out/campus.json"
lab run "$out/campus.json" --intent 9=academy.defend@1 --days 1
node --input-type=module -e 'import fs from "node:fs"; const g=JSON.parse(fs.readFileSync("games/anima/base.json")); g.entry={mode:"party",eligible:["port.member"],limit:2}; console.log(JSON.stringify(g))' > "$out/party.json"
lab controllers "$out/party.json" --party 1,3 --save "$out/team.json"
lab controllers "$out/party.json" --load "$out/team.json" --party none
```

交接不会重复支付成本。已开始的动作继续运行，接管取消等待中的自主唤醒。释放空闲自主个体后下一刻恢复行动。删除最后一名受控者按 successor 和 onLoss 处理。end 结束玩家控制，仍可观察世界。行为与指令顺序见[公开契约](../../docs/NEXUS.md)。

### 独立扩展挑战

在 [447adc0](https://github.com/headlezmanny-source/General-Engine-Text-System/commit/447adc0d7989b4caf6da40096607d1804ee2fff2) 冻结契约后编写 [17d5827](https://github.com/headlezmanny-source/General-Engine-Text-System/commit/17d58273a6f743aad17867a30c5dc8303f429eec)。两次 packages/core Git 树均为 87637f038f85c973d271eb899a7670f74617dd50。挑战只添加独立 JSON、测试和测量脚本。声明 port@1，加入通过资格布尔字段、申请互动、延迟登记事件、受限评议动作及绑定。技能 2 的玩家向技能 5 的导师申请，第 3 刻被拒并增长 1 点，第 15 刻再次申请，第 18 刻获资格，读档后第 19 刻完成登记，第 25 刻完成评议。移除模块后基础包照常运行，相关存档被拒。

1,329 字节，8 个预算单位。重复项集中在完整命名空间、能力清单、授权和绑定。预算降到 7 能得到明确诊断。文档易误解之处是拒绝也会触发 finish，故成功登记放在通过分支单独 emit。任意凭证链、多人会签、跨内容升级未实现。[四轮数据](academy.json)去掉首轮，20 次打开中位耗时从 13.79 增至 19.89 毫秒，365 天推进从 5.47 增至 53.85 毫秒，存档从 3,551 增至 4,123 字节。活跃扩展引入目标检索和大量资格判断，调度数相近仍有明显成本。此项属于新增工作负载。下一步应先研究已获资格者的无效查询。

### 组合实验和意外结果

[原始数据](pairs.json)用种子 1 至 20，每个种子运行五种组合到 72 刻，再从第 36 刻断点复跑。100 条连续和恢复结果都相等。每个模块只通过已声明依赖和事件契约参与。SOCIAL 单独出现于现代包，MAGIC 不依赖 PSYCHE。LAW 的示例明确依赖 CONFLICT，SERVICE 依赖 LAW。缺少必需依赖会被拒绝。

|逐层加入模块|平均调度|平均失败|平均边数|平均存档字节|
|---|---:|---:|---:|---:|
|基础|90.65|0|5.80|3,362|
|CONFLICT|107.40|0.75|5.80|3,738|
|LAW|146.95|21.40|5.80|3,847|
|SERVICE|164.15|30.10|5.80|4,003|
|SOCIAL|192.95|30.05|29.25|5,434|

种子 1 的任务 16 在第 5 刻把主体 5 的体力降至 0、目标 3 的状态从 5 降到 4。完成订阅 23 在第 6 刻评估政策，27 在第 7 刻创建编号 10 的记录，35 在第 8 刻使服务需求从 0 到 1。另一分支 24 在第 7 刻为同一对角色建立信任边。政策观察完成和剩余体力，成功挑战的 outcome 事件独立计数。各次 LAW 平均创建及关闭 7 份记录，SERVICE 平均处理 7 份，末态需求为零。多个自主角色竞争同一临时目标，引发取消和过期回滚。另以种子 42 运行完整场景得到 41 次失败，其中删除目标取消 25 次，完成条件失效 16 次。此实验证明契约可组合，无法证明真实社会行为。

## 验证和交付决定

[原始 47 项](genesis-tests.txt)、[基线 69 项](foundation-tests.txt)、[最终 89 项](tests.txt)均通过。新增覆盖条件字段、非法选择、预算、失败不采纳、顺序、授权、身份、坏档、待办、模块移除和挑战。真实 Chromium 141.0.7390.0 断网，在 1366 和 390 像素视口的 [v1](browser-v1.json)、[v2](browser-v2.json)、[v3](browser-v3.json) 分别通过 20、20、16 个检查点。包含表单重建、待办中导出、读档后完成以及文本插入。首个系统 Chromium 入口缺少实际二进制，改用独立测试目录中的 Chromium 141，无新增工程依赖。校验器首次发现新浏览器脚本格式不一致，修正后完整重跑通过。离线包 380,935 字节，SHA-256 为 f18cd8c8412ad8dc019a8003406686edf8877c3dbdd8f9ac67b61fd8ba586002。

沿用原 v1、兼容封装和 v2 合约，v3 重建身份、保存控制权和游标。不提供跨机制或更换模块后的无损转换。见[迁移](../../docs/MIGRATION.md)。资源边界包括 1 MiB 内容、64 MiB 存档、解释器深度和指令数、图与队列预算。JSON 无脚本回调。主机负责外部命令、文件权限和过程隔离。指纹无法鉴别存档来源。内容和存档验证均可能消耗大量 CPU 与内存。资料仅覆盖工程测试，未做外部安全审计。

```sh
git switch phase/003-anima
npm ci --ignore-scripts --no-audit
npm run typecheck && npm run lint && npm run build
git diff --exit-code schemas
npm test && npm run lab -- verify && npm run evidence
npm run bench -- fast && npm run bench:foundation -- quick
node benchmarks/contention.mjs | cmp - reports/foundation/contention.json
CHROME=$(command -v google-chrome) npm run browser
git diff --exit-code 447adc0 17d5827 -- packages/core
git rev-parse HEAD:packages/core
```

三代百年、读写峰值、动态清理、风暴和所有微实验复现见[性能报告](PERFORMANCE.md)。下一检查点建议为实际 Windows ↔ Android 存档来回、低内存长尾和独立作者盲测。请所有者决定三层 PR 的评审合并顺序、许可、发布和是否扩展多轮交互。当前不建议解除展示层冻结。
