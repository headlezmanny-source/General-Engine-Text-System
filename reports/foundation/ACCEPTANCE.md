# GETS Phase 002 · FOUNDATION 工程交接

**0.2.0-rc.1 已完成本阶段工程验证，处于草稿评审。** [仓库](https://github.com/headlezmanny-source/General-Engine-Text-System) · [PR #2](https://github.com/headlezmanny-source/General-Engine-Text-System/pull/2) · [前置 PR #1](https://github.com/headlezmanny-source/General-Engine-Text-System/pull/1)

开发分支 phase/002-foundation 叠在 phase/001-genesis 的 f6c41a7f17dc40b50d9711951fd0af82fd61935a 上。[首个计划提交](https://github.com/headlezmanny-source/General-Engine-Text-System/commit/c1486626c0f35fcabf647834b701b2906ee9a610) 之后才开始改实现。使用已核对文件内容的本地镜像和 GitHub API 逐次快进，每次比对完整 tree SHA。提交信息中的本地检查点与 GitHub 提交 ID 不同。最终运行时与播放器在 5e6503f7e9be873831867ee47570fd6f2610b87d 的干净导出中复验，[对应 CI](https://github.com/headlezmanny-source/General-Engine-Text-System/actions/runs/52910638018) 成功。后续补齐的评分干预、独立记录与工作流在 [392937a 的 CI](https://github.com/headlezmanny-source/General-Engine-Text-System/actions/runs/52910804114) 通过。最新提交及其 CI 以 PR 为准。两个 PR 均保留草稿，未合并、打标签或发布，许可未更改。

## 范围与证据

|工作包|已验证内容|约束及追踪入口|
|---|---|---|
|A 审计|原版 47 项回归、同机 B03、队列、输入、GC、序列化和 CI|[审计](AUDIT.md) · [性能及全部长测命令](PERFORMANCE.md)|
|B 生命周期|静态原型与组件、递增 ID、按类型和地点查询、生成、删除、目标失效、所有者清理与重载|[内核](../../packages/core/foundation.ts) · 每笔交易至多新建和删除各一个。非空持有者拒绝删除。|
|C 规则|五种作用域，嵌套短路逻辑、整数运算、条件效果、双实体事务、提交重验与回滚|[模块与校验](../../packages/core/modules.ts) · 无任意循环、动态求值或跨地点批量操作。|
|D 事件|独立定时、周期、归属、取消、订阅、顺序、父事件、传播与调度预算、持久化|[索引堆](../../packages/core/agenda.ts) · 连锁深度 8。删除通知无主体，事件不携带任意目标。|
|E 关系|有向及无向、边属性、度约束、邻接、修改、解绑、删除清理和稀疏压力|[固定顶点实验](edges.json) · 每个实体最多 256 条邻接边。|
|F 所有权|持有者库存、容量、栈、唯一序号、槽位、显式生成或消耗和原子转移|[状态及撤销](../../packages/core/state.ts) · 扁平容器排除环，同一持有者同款唯一物品限一件。|
|G 组合|清单、精确依赖、稳定顺序、命名空间、冲突、内容指纹、两档预算|[契约](../../docs/AUTHORING_V2.md) · world 字段共享，模块间没有权限隔离。|
|H 存档|新实例校验后采纳、跨运行时接续、模块版本、旧档封装、20 次读回与连续对照|[迁移说明](../../docs/MIGRATION.md) · v1 模板 ID、预扣费与同步触发语义原样保留。没有自动改写为 v2 游戏。|
|I 决策|效用、目标与上下文得分、优先级、惯性、短期加分、失败反馈、冷却、同分顺序|每主体一个在执行的动作。只检索同地同类前 16 或 64 个 ID，再过滤。未引入搜索规划。|
|J 创作|scaffold、compose、validate、explain、inspect、migrate，错误带路径、规则及相关上下文|[AI 指南](../../docs/AI_AUTHORING.md) · [结构模式](../../schemas) · 运行时校验补充跨表和资源约束，未提供编辑器或逐字符源码位置。|
|K 可扩展性|三种内置 v2 场景和一个独立组合场景，均通过连续与分段、模块重排、追踪开关对照|[场景测试](../../tests/challenge.test.mjs) · [源码调研](../../research/FOUNDATION.md) · [决策](../../decisions)|

## 作者验证

- [定居点](../../games/foundation/settlement.json)和[医院](../../games/foundation/hospital.json)使用同一版 goods 清单。前者由入职、生产、交易和邻里互助构成。后者由到达、分配、领用和完成构成，仅作抽象服务队列示例。
- [远征](../../games/foundation/expedition.json)的手动领队与三个自主实体共用装配、移动、测绘、返程和补给动作。一天内的操作顺序影响工具与电量。测试完整走过两次测绘和补给。
- 先在 c31081790468497d7e20e6d3401e22ac2e6be17d 提交创作契约，再在 [b4e69a2](https://github.com/headlezmanny-source/General-Engine-Text-System/commit/b4e69a21dad48e9e69b78bfb915258308280e80c) 仅新增 [signal.json](../../games/foundation/signal.json) 与 [array.json](../../games/foundation/array.json)。前后 packages/core 的 Git 树均为 aab453828a6d7e7718fb907932cdfde392ea05c4。前者可单独运行，后者依赖 sky@1，使用两个接收器、一个扫描主体和完成订阅。种子 42 下十天产生 10 个观测窗，组合后归档 20 次。此项验证契约可用性，由同一实现者执行，仍需独立作者试用。
- 创作摩擦包括重复填写本模块全名、重复绑定行动列表、场所字段的动态检查、手写同名共享字段约定。组件只复用字段，不能拼入动作；现有条件能表达逐对交互，无法直接对全部符合条件的邻居聚合。未添加任何场景分支。

## 配对实验

[原始轨迹、20 个种子及汇总](pairs.json)由 LAB pairs 生成。每个场景在种子 42 至 61 的第 5 天存档，每个存档复制三份并核对指纹，只改变一个世界字段，然后模拟至第 30 天。120 条轨迹每日核对人口、资源或边守恒。下表列各组累计均值，包含相同的前五天。

|干预|正常 3|减量 1|中止 0|
|---|---:|---:|---:|
|医院累计完成|71.95|44|19|
|医院末态总实体|4.05|32|57|
|医院休息次数|263.65|360.2|464.25|
|定居点餐次|412.75|389.90|135.75|
|定居点访问次数|382.80|317.35|452.50|
|定居点失败次数|2.10|167.70|8.80|

医院的到达时间与供给周期由内容指定。领用、服务、休息、积压和操作冲突取决于共享库存、匹配关系和并发时序。种子 42 的对照组中，事件 592 在第 530 刻领取物资，随后任务 595 选中实体 57，在第 536 刻消耗一份、完成操作并移除目标，再启动 601。零供给组耗尽初始及前五日共 19 份物资后，仍有分配与休息，服务停滞，末态 57 个实体中有 54 个待服务。继续无限到达会碰到人口上限。较高供给下分配竞争更频繁，失败次数也更高。

定居点的到达上限和生产率是输入。三档雇用数都是 12，不能据此声称产量改变就业。低产量下发生比完全停产更多的冲突。种子 42 的第 619 刻，主体 4 为两座仓库打出相同的 30 分，按 ID 选中第一座。第 623 刻任务 1141 完成重验时第一座已空，第二座还有 87 份。交易回滚，主体转向访问。多个主体沿相同的同分规则反复争用首个目标。

[补充干预](contention.json)在一个新内容包中保留 1 的产量，使用相同第 5 天存档再做 20 对比较。只切换评分中的库存项，关闭时逐种子核对与原实验的动作数、失败数、餐次。开启后 20 对均减少失败并增加餐次。平均失败从 167.7 降至 2.1，餐次从 389.9 增至 412.75。该改变未进入原场景或内核。结果表明这一冲突可用轻量内容规则缓解。没有测量复杂规划器，没有证明其他场景也能获益。

这些观察说明规则存在因果耦合。它们不证明现实模型有效。未见调度器卡死，零供给导致业务停滞，平分选择导致拥挤。没有做长期周期检测、全参数搜索或真实行为校准。

## 验收与复现

[69 项测试](tests.txt)均通过，保留原 47 项，另有 22 项新测试。六个固定种子的属性测试共 472 次生成，覆盖优先队列模型、输入、意图流、守恒、取消和无效引用。真实 Chromium 141.0.7390.0 断网加载本地单文件，1366 和 390 像素视口，[v1](browser-v1.json) 20 个与 [v2](browser-v2.json) 20 个检查点均与 Node 对照一致，另测旧档、手动定向、文本注入和坏档后状态保留。干净构建和开发构建的单文件均为 345,674 字节，SHA-256 为 `cb2d970aca78f2355ef9fd128c078478572167a3c224dfd47dcc5378b3bfd859`。未验证 Windows 或 Android 实机。

同机两轮原版和两轮兼容各 83,465,060 次调度，末档 214,187 字节。两轮整段吞吐变化 +0.35% 和 −2.49%。两轮独立扩展百年各 11,595,150 次调度、0 次失败、四个指纹一致，末档 342,084 字节。首末采样吞吐均满足 20% 上限。万人短测单日最大观测延迟达 114.56 毫秒。原版首轮 RSS 约 97 至 203 MiB，GC 后活动堆约 15 MiB。仍需评估原生分配与保留页。[短测](fast.json) · [扩展短测](quick.json) · [完整方法、失误和复跑脚本](PERFORMANCE.md)。

在完整 Git 仓库下用 Node 24 和 Bash 执行。下列 Chrome 命令假定已安装 google-chrome，其他路径可直接设置 CHROME。输出文件用独立临时目录防止覆盖。

```sh
git switch phase/002-foundation
npm ci --ignore-scripts --no-audit
npm run typecheck && npm run lint && npm run build
git diff --exit-code schemas
npm test && npm run lab -- verify && npm run evidence
npm run bench -- fast && npm run bench:foundation -- quick
CHROME=$(command -v google-chrome) npm run browser
node benchmarks/contention.mjs | cmp - reports/foundation/contention.json
out=$(mktemp -d)
node packages/lab/cli.mjs scaffold "$out/starter.json"
node packages/lab/cli.mjs validate games/foundation/hospital.json
node packages/lab/cli.mjs explain games/foundation/hospital.json --rule ward.finish
node packages/lab/cli.mjs run games/foundation/expedition.json --intent 1=trek.fit --days 1
node packages/lab/cli.mjs compose games/foundation/signal.json games/foundation/array.json --save "$out/sky.json"
node packages/lab/cli.mjs run "$out/sky.json" --seed 42 --days 10 --trace 0
node packages/lab/cli.mjs migrate games/petri-dish.json --load tests/fixtures/genesis.save.txt --save "$out/wrapped.json"
node packages/lab/cli.mjs run petri-dish --load "$out/wrapped.json" --days 20
```

## 浏览器复验记录

[CI 52911128165](https://github.com/headlezmanny-source/General-Engine-Text-System/actions/runs/52911128165) 和 [CI 52911304808](https://github.com/headlezmanny-source/General-Engine-Text-System/actions/runs/52911304808) 在拒绝坏档后等待 download 事件超过 6 秒，发生在连续多次导出时。日志没有确认根因。测试现在把各场景的文件往返放在独立离线浏览器上下文中，同时另测同一页面依次切换三种场景并推进一天。保留全部存档比对和 6 秒超时，额外核验错误原因及下载状态。调整后本机连续三次 v2 输出与 browser-v2.json 逐字节一致。只改测试和记录，播放器与内核未变。高频连续导出的浏览器差异仍值得跟踪。

## 安全与下一检查点

存档兼容指纹不提供身份认证或防作弊。导入会构造完整对象，字节与节点上限不能保证低端设备流畅。内容没有主机脚本、网络和文件访问权限，但解释执行仍可能耗尽单次推进预算。跨调用反复推进可持续消耗 CPU。外部指令属于受信操作。运行时检查实体与库存引用，作者自定义整数没有通用引用类型。此阶段未做第三方安全审计。

优先复测拥挤桶中高 ID 的饥饿、导入峰值及低端设备尾延迟，再决定是否将可选轮换策略作为新版本语义。保留[展示层待办](../../docs/PRESENTATION_BACKLOG.md)。无需为上述验证启用 LOD、引入 LLM 或改动 UI。合并顺序、许可选择和发布都留给所有者。
