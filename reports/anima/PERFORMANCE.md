# ANIMA · FOUNDATION 复验与性能记录

Linux x64 6.18.64，AMD EPYC 9V74，9 个可见并行单元，10,451,402,752 字节 RAM，Node 24.24.0。长跑与大规模负载用 512 MiB old space、显式 GC、种子 42，单线程精确调度。共享主机，未锁频，部分长跑、编译与短实验时间重叠。耗时包含调度噪声。每条百年路径本轮各一次，短测按下文重复。保留 [FOUNDATION 的双轮原始对照](../foundation/PERFORMANCE.md)。新实验不能证明小幅性能差别具有统计显著性。

## 等负载门槛

GENESIS 在 f6c41a7 和新分支分别跑同一个原始 B03。FOUNDATION 在 3b64e43 和新分支跑同一份扩展基准。两组各预热 30 天，另建 1,000 实体世界，推进 36,500 天。在第 1、10、50、100 年分别取末 150 天的五段 30 天窗口，验证读回。吞吐变化用基线总毫秒除以新总毫秒再减一，总时长含检查点。每组四个检查点的调度数、指纹、存档大小和动作计数均逐项相等。整段与首末窗口的回退均小于 20%。[自动复核](../../benchmarks/verify-anima.mjs)随 npm run evidence 执行。

|原始记录|累计调度|基线 → 新版秒|整段吞吐变化|新版首 → 末窗调度/秒|最终存档字节|
|---|---:|---:|---:|---:|---:|
|[GENESIS](genesis.json) / [兼容](compat3.json)|83,465,060|91.227 → 90.614|+0.68%|907,756 → 982,122|214,187|
|[FOUNDATION](foundation.json) / [兼容](v23.json)|11,595,150|71.233 → 76.581|−6.98%|146,970 → 197,762|342,084|
|[ANIMA 独立基准](century.json)|12,167,000|首次建档|无同构旧版|272,247 → 298,828|284,195|

第三行是每段全区间均值，和前两行的末窗采样方式不同。ANIMA 预热 720 刻，生成 1,000 个体，72 刻一次单主体写入。末态 1,000 个任务，零失败，GC 后活动堆 15.2 MiB。每个检查点重载并比对完整存档。不能按总耗时给三个场景排名。短对照 [B01 前](b0.json)、[后](fast3.json)、[扩展前](q0.json)、[后](quick3.json)仅作冒烟测试。GENESIS 两份 [GC 基线](genesis.jsonl)和[兼容记录](compat3.jsonl)按检查点顺序排列。

## 目标与决策质量

[策略微实验](probe-final.json)每轮在 1,024 个单调分值 ID 上执行 4,096 次查询，每次读 64 项。可选者为 7 的倍数及末项。末轮固定前缀只读到 64 个不同目标，平均最高分 63，未命中末项。按 64 步轮换覆盖 1,024 个目标，平均 540.38。确定性有放回抽样平均 922.94。资格索引轮换平均 851.56，预排序索引达到 1,023，但仅覆盖最高 64 项。索引只建一次，未计动态写入维护，无法推广到随主体和关系改变的评分。选择保存游标的分块轮换，每轮再偏移一位，保留每次选择的硬上限。原 v2 前缀不变。

[实际规则实验](targets.json)在随机分值桶以副本观察前 16 次候选，每次都核对真实自主赢家。1,024 个 ID 全部出现，4,095 次完成中只有 30 个不同赢家，平均 1,013.63 分，全局最高 1,023。三轮各推进 4,096 步，111.5、52.0、74.8 毫秒，第三轮第 1,900 刻重载，终态指纹相同。冷启动与重载单列。第一次探针在忙碌时请求选项，只记录了 64 个候选，见 aa81563。修正方式为分别复制游标状态、接管并撤销未提交的任务，独立观察下一次选项，保持原世界自主运行。覆盖不保证每个目标获选。冷却和移动也会改变覆盖范围。

## 分配和导入

[基线](probe-base.json)、[初改](probe-staged.json)、[最终](probe-final.json)使用 10,000 个四字段主体、每刻完成、12 刻预热、20 刻测样，存档 2,548,180 字节。每轮导入前 GC，读回后比较完整字串。去掉重复 Zod 全表解析，保留每行检查、头部校验和所有引用重建。可信宿主可每 512 行让出一次。四次中位数从 151.29 降至 108.57 毫秒。最终各次最长连续片段 26.97–33.10 毫秒。LAB 使用 setImmediate，浏览器使用零延迟定时器，后者有额外调度开销。字节检查、JSON.parse、树遍历和角色再生成仍可能同步阻塞，不能承诺单帧完成。

最终探针在显式 GC 前后 heapUsed 从 120.0 降至 24.4 MiB，序列化耗时 83.89 毫秒，完成时 RSS 233.4 MiB，进程截至此时峰值 248.1 MiB。四轮导入累计峰值 250.7 MiB，原版 256.4 MiB。高水位包括之前的模拟、序列化与重读校验，无法单独归因到导入。扩展百年末 GC 后基线 RSS 290.1 MiB、堆容量 153.3 MiB、活动堆 13.7 MiB。新分支分别为 292.3、156.8、15.5 MiB。探针保留 external、arrayBuffers、malloced_memory 和 total_physical_size。

[分配跟踪](gc.json)独立以千人预热 30 刻，每段 25 万次调度，共四段。提取 V8 trace-gc-nvp 的 allocated、暂停、类型和显式 GC 标记，估算每次调度分配 2,956–2,967 字节，每毫秒约 0.66–1.49 MB。计入测试框架与 GC 开销。主要短命对象包括决策候选、上下文、事务日志、闭包和排队任务，尚未用分配栈逐类归因。四段 GC 后活动堆约 17.0、16.9、17.0、12.0 MiB，RSS 后期仍接近 277 MiB。结果支持分配压力和保留容量的解释，无法据此排除小泄漏或分离原生碎片。

## 新工作负载

[四轮原始数据](workloads.json)保留冷轮，表中用后三轮中位数。人口测试记录创建前后显式 GC 堆差值，包括编译、索引和调度。部分小差值受运行时缓存影响。

|样本|观测结果|
|---|---|
|500 个普通 / 具名 / 生成实体|增量活动堆 295,664 / 724,448 / 481,432 字节，具名每人含 256 字符传记和共享档案|
|10,000 个生成实体|72.4 毫秒，约 138,132 个/秒，活动堆增量 10,237,720 字节|
|20,000 次双人控制权变更|42.2 毫秒，保留控制权之外的自主唤醒|
|10,000 次发起并撤回|9.46 毫秒，末态仅原有一个唤醒|
|1 / 16 / 64 / 128 个模块，每轮编译 20 次|总计 6.75 / 13.99 / 34.83 / 66.15 毫秒|
|0 / 32 个空模块|交替先后，预热 720 刻后各 200,000 次调度，538 / 514 毫秒，没有观察到稳定的额外轮询成本|
|混合人口，180 个生成者，720 刻|2.30 秒，36,902 次调度，3,820,283 次资格判断，5,973 次失败，末态 184 实体、10,318 边。拥挤争用明显，四轮指纹相同|

[旧压力矩阵](stress3.json)保留三轮 10 万次替换、10 万次库存操作、稀疏边、模块解析、反复恢复和五路事件风暴。风暴各 59,531 次调度，47,625 次预算回滚，待办清空。万人扩展世界的三次读档为 179.7、175.7、150.0 毫秒，末次 GC 后 RSS 334.6 MiB。另见[固定顶点边测试](edges.json)。第一次撤回夹具删掉事件又保留对 port.enter 的引用，编译器报 REFERENCE。b9d0cbf 同步去掉无用引用后重跑。第一次基线从无 .git 的导出目录执行，脚本无法获取 SHA，显式提供 GETS_COMMIT 后完成。运行时限制均未调整。

## 复现

使用完整 Git 仓库，先执行交接中的安装和构建。用新的临时目录保留每次输出。重跑的元数据会使用当前提交。

```sh
set -eu
out=$(mktemp -d)
base=3b64e431bc86fce8e666f7654efe9c6e01249961
old=f6c41a7f17dc40b50d9711951fd0af82fd61935a
for rev in "$old" "$base"; do
  mkdir "$out/$rev"
  git archive "$rev" | tar -xC "$out/$rev"
  ln -s "$PWD/node_modules" "$out/$rev/node_modules"
done
cp benchmarks/gc-probe.mjs "$out/$old/benchmarks/"
cp benchmarks/refine.mjs "$out/$base/benchmarks/"
measure_genesis() {
  GETS_COMMIT="$1" BENCH_OUT="$out/$2.json" GC_OUT="$out/$2.jsonl" node --import ./benchmarks/gc-probe.mjs --expose-gc --max-old-space-size=512 benchmarks/run.mjs longitudinal 600 >/dev/null
}
measure_anima() {
  node --expose-gc --max-old-space-size=512 "benchmarks/$1.mjs" "${2:-}"
}
(cd "$out/$old" && npm test && measure_genesis "$old" genesis)
(cd "$out/$base" && npm test && GETS_COMMIT="$base" OUT="$out/foundation.json" npm run bench:foundation -- century && GETS_COMMIT="$base" measure_anima refine > "$out/probe-base.json")
measure_genesis "$(git rev-parse HEAD)" compat3
OUT="$out/v23.json" npm run bench:foundation -- century
OUT="$out/stress3.json" npm run bench:foundation -- stress
GETS_COMMIT=$(git rev-parse HEAD) measure_anima refine > "$out/probe-final.json"
measure_anima edges > "$out/edges.json"
measure_anima anima century > "$out/century.json"
measure_anima anima > "$out/workloads.json"
measure_anima anima pairs > "$out/pairs.json"
node benchmarks/anima-targets.mjs > "$out/targets.json"
node benchmarks/academy.mjs > "$out/academy.json"
node --expose-gc --max-old-space-size=512 --trace-gc-nvp benchmarks/allocation.mjs | node benchmarks/parse-gc.mjs > "$out/gc.json"
npm run evidence
```

GitHub 连接器逐次建立提交，按完整 Git tree SHA 和上游头校验，每次只快进。原始本地提交前缀到 GitHub 的映射如下，历史基线 SHA 本身未变。

|本地|GitHub|范围|
|---|---|---|
|98ffb5d|daede0b|第一版分段校验与探针|
|4da12e7|35776f4|最终 Core，兼容百年和旧压力矩阵|
|93d2746|df416d3|配对实验和分配探针|
|f6e1e47|b9d0cbf|ANIMA 百年与微基准|
|917d97b|447adc0|公开契约冻结，挑战实验以此 Core 执行|
|99fa99b|17d5827|独立模块与验证|
|2f976bf|90affe7|干净构建、浏览器、最终探针和边实验|
|4660960|f924d1f|内核查询探针，运行于 Linux Node|
