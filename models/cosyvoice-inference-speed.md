# CosyVoice 的 9 倍加速，快在哪儿？

[阅读与朗读第 01 期](../audio/index.html#cosyvoice) · [逐字稿](../audio/cosyvoice.txt) · 2026 年 12 月 26 日

[直达第七章 · 自定义 KV 缓存插件](#cosykv) · [收听第 04 期补篇](../audio/index.html#cosykv)

要让同一位主播读完一百条新闻，先看整批需要多久。要让电话里的第一声“早上好”来得更快，先看请求发出后，多久能收到第一段可播放的声音。两件事都叫加速，却可能随着并发增加朝相反的方向变化。

**FlashCosyVoice 报告的约 9 倍，指的是 CosyVoice2-0.5B 在特定离线批处理配置下，相对单条 PyTorch 基线的吞吐提升。** 这篇笔记复核了项目的测试表和推理代码。下面的 GPU 数字均引自项目方，计算示例只对这些数字进行换算。本期旁白使用微软云扬合成，不能用来评价 CosyVoice 的音质。

## 一、从参考录音到一段可以播放的声音

假设参考录音里说的是“早上好，今天是星期六”，新稿是“明天有小雨”。零样本声音复刻能利用参考录音的音色和说话方式来念新稿，无须为每句话重新训练模型。

| 环节 | 输入和输出 | 时间花在哪里 | 优先验证 |
| --- | --- | --- | --- |
| 参考特征提取 | 参考录音和逐字稿变成说话人向量、参考语音 Token、梅尔频谱及文本 Token | 重采样、特征提取、编码 | 同一份参考材料预处理一次 |
| 语言模型（LLM） | 读入参考和目标信息，依次生成新语音 Token | 长句要反复执行解码步骤 | 缓存历史状态，多条请求合批 |
| 声学模型（Flow Matching） | 结合语音 Token、音色向量和参考频谱生成目标梅尔频谱 | 多次调用同一个估计网络 | 单独调整批量、精度和 TensorRT |
| 声码器（HiFT） | 将频谱转成 PCM 波形 | 波形合成、分块衔接 | 单独计时，检查段落边界和首块等待 |

**固定音色可以先省掉哪部分？** 官方接口 `add_zero_shot_spk` 将参考条件存进 `spk2info`，再给 `inference_zero_shot` 传 `zero_shot_spk_id`，就能复用整套条件。缓存命中后仍需处理新稿、生成新 Token 和波形。更换录音、参考稿、模型或前处理版本时，要更新缓存。每次上传不同参考音频的服务，应单独测试未命中的耗时。

源码见 [官方示例](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/example.py#L36-L50) 和 [参考条件的提取与读取](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/cosyvoice/cli/frontend.py#L168-L189)。

## 二、一张卡怎样同时读多篇稿子

[CosyVoice 2 论文](https://arxiv.org/abs/2412.10117)给出的语音符号速率是 25 Hz。十秒语音约对应 250 个语音 Token。一个 Token 代表约 40 毫秒的音频内容，显卡生成它要花多久则取决于运行配置。

**同一条请求里，后一个 Token 依赖前面的结果。** 如果有 32 条独立的新闻，可以让显卡在一轮解码中，分别预测每条活跃请求的下一个 Token。矩阵运算的批次变大，读入的模型权重可以供多条请求一起使用。每条新闻仍需依次读完，整批的总产出却能提高。

FlashCosyVoice 借鉴了 vLLM 的调度设计，自带轻量推理引擎。源码里可以看到三类不同的复用。

| 复用对象 | 命中条件 | 节省的工作 |
| --- | --- | --- |
| 参考特征 | 同一套参考录音、文字和模型配置 | 省去录音的重复编码，适用于固定主播 |
| 请求内 KV 缓存 | 同一条序列继续解码 | 保存历史注意力的键和值，不必重新计算全部历史投影。原版也使用这项缓存 |
| 跨请求前缀缓存 | 开头连续相同的完整 Token 块 | 节省命中部分的预填充计算，仍须生成新内容 |

这里很容易高估第三项。该版本将输入按“起始符、参考文本、目标文本、任务符、参考语音”拼接，默认缓存块为 256 个 Token。假如前 30 个 Token 相同，第 31 个就换了新稿，连第一个完整块都没有命中。固定主播服务要分别记录参考特征命中率和前缀命中的 Token 数。

[输入顺序和生成过程](https://github.com/xingchensong/FlashCosyVoice/blob/ed0e01e500deb578cb3720c0fbba7988cacfda3d/flashcosyvoice/cosyvoice2.py#L64-L110) · [块管理](https://github.com/xingchensong/FlashCosyVoice/blob/ed0e01e500deb578cb3720c0fbba7988cacfda3d/flashcosyvoice/engine/block_manager.py#L61-L94) · [缓存配置](https://github.com/xingchensong/FlashCosyVoice/blob/ed0e01e500deb578cb3720c0fbba7988cacfda3d/flashcosyvoice/config.py#L56-L70) · [分步调度](https://github.com/xingchensong/FlashCosyVoice/blob/ed0e01e500deb578cb3720c0fbba7988cacfda3d/flashcosyvoice/engine/scheduler.py#L24-L77)

## 三、模型还在哪些地方省时间

- **语言模型按阶段选择算子。** 预填充阶段一次处理不同长度的输入，解码阶段直接读取 KV 缓存。[注意力实现](https://github.com/xingchensong/FlashCosyVoice/blob/ed0e01e500deb578cb3720c0fbba7988cacfda3d/flashcosyvoice/modules/qwen2_components/layers.py#L15-L146) 使用 FlashAttention，并在部分归一化、激活运算上使用 `torch.compile`，减少中间数据读写和调度开销。
- **声学模型单独组小批次。** Flow 从噪声出发，反复估计更新方向，逐步得到目标频谱。此版本保留了 [10 步求解](https://github.com/xingchensong/FlashCosyVoice/blob/ed0e01e500deb578cb3720c0fbba7988cacfda3d/flashcosyvoice/modules/flow.py#L90-L197)。有条件与无条件分支合在同一轮网络计算中，32 条语音可对应 64 份估计器输入。减小批量能缓解显存压力。半精度能减少部分计算和数据搬运，实际收益要单测。[Flow 按批执行，HiFT 仍逐条执行](https://github.com/xingchensong/FlashCosyVoice/blob/ed0e01e500deb578cb3720c0fbba7988cacfda3d/flashcosyvoice/cosyvoice2.py#L112-L151)。
- **把准备和写盘移出主要计算循环。** 多进程预取下一批输入，用线程池异步保存成品。评估生产任务时应等所有写盘结束，再统计成功输出的总时长。
- **核对实际开关。** 项目实现了 CUDA Graph，能对重复的 GPU 操作进行录制和回放。但核对的 [命令行入口](https://github.com/xingchensong/FlashCosyVoice/blob/ed0e01e500deb578cb3720c0fbba7988cacfda3d/flashcosyvoice/cli.py#L291-L306) 显式指定了 `enforce_eager=True`，会跳过[该引擎的显式图捕获](https://github.com/xingchensong/FlashCosyVoice/blob/ed0e01e500deb578cb3720c0fbba7988cacfda3d/flashcosyvoice/engine/model_runner.py#L32-L44)。公开表格不足以拆出每项优化各自贡献的倍数。

## 四、把九倍还原成实际时间

离线批处理采用同一个统计窗口。**批量实时系数 RTF = 整批经过的秒数 ÷ 所有成功输出的音频总秒数**。它越小，单位时间内合成的音频越多。反过来，1 ÷ RTF 就是每秒完成多少秒成品音频。

[FlashCosyVoice 项目基准](https://github.com/xingchensong/FlashCosyVoice/tree/ed0e01e500deb578cb3720c0fbba7988cacfda3d#performance-benchmark)使用一张 H800 80 GB、CosyVoice2-0.5B 和中、英、日、韩共 2,000 条请求，关闭文本前端。作者说明 Flash 测试做了重复运行。下表最后一列是等量换算。

| 测试配置 | RTF | 累计生成 1,000 秒音频的折算耗时 |
| --- | ---: | ---: |
| PyTorch，LLM 与 Flow 均为 FP32，单条 | 0.487 | 487 秒 |
| 项目对比的 vLLM 示例，单条 | 0.167 | 167 秒 |
| FlashCosyVoice，BF16 LLM、FP32 Flow | 0.086 | 86 秒 |
| FlashCosyVoice，BF16 LLM、FP16 Flow | 0.055 | 55 秒 |

- 以 PyTorch 单条为起点，487 ÷ 55 约为 **8.85 倍**。以该 vLLM 示例为起点，167 ÷ 55 约为 **3.04 倍**。
- 两个 Flash 配置的差距为 86 ÷ 55，约 **1.56 倍**。这个差距已包含在前面的总收益中。
- Flash 的数据加载批量为 1,024，Flow 批量为 32，其余对照组批量为 1。结果同时反映了运行方式、引擎与精度的变化。**不能把 0.055 解读为每句话 55 毫秒就能出声。**

## 五、在线对话该看哪一组数

[官方 CosyVoice2、UNet 和 Triton 测试](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/runtime/triton_trtllm/README.Cosyvoice2.Unet.md#L91-L125)用了单张 L20，只有 26 对参考音频和目标文本，约 170 秒音频。下表截取的是开启固定音色缓存的流式结果。它与 H800 离线测试是两套独立实验。

| 并发数 | 首段音频返回时间 P50 | 整批 RTF |
| ---: | ---: | ---: |
| 1 | 184.81 毫秒 | 0.1155 |
| 2 | 316.83 毫秒 | 0.0905 |
| 4 | 903.68 毫秒 | 0.0733 |

并发从 1 增到 4，整批产出提高约 58%，首包中位时间却变成原来的约 4.9 倍。用户听到声音还要经过传输、解码、缓冲与播放。压测时要说明计时终点，区分第一段可播放音频到达客户端和设备实际出声。

**如果是实时语音助手**，先记录参考特征、排队、首批语音 Token、首段 Flow 与声码器的耗时。流式输出能在全文生成完之前交付第一段音频。块太小会增加重复处理，太大又会推迟首包。可以尝试较短的首块，随后逐渐放大。

**如果输入端也在逐字流入**，要区分流式输入和流式音频输出。所核对的 [官方 Python 推理入口](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/cosyvoice/cli/model.py#L101-L116) 对文本生成器输入和 vLLM 同时启用做了限制。完整文本配合流式音频输出是另一条路径。官方的 `load_vllm` 针对 LLM，[`load_trt`](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/cosyvoice/cli/model.py#L83-L93) 针对 Flow 里的估计网络。

## 六、在自己的机器上找下一处瓶颈

从官方 L20 离线表的一个例子开始。TensorRT-LLM 在批量 16 时，总耗时 6.63 秒，其中语言模型占 2.01 秒。若各段串行、其余耗时不变，哪怕语言模型完全不花时间，也还有 4.62 秒。下面这个小实验可以用自己的分段计时替换。

```python
total, llm = 6.63, 2.01
rest = total - llm
for factor in (2, 10, float("inf")):
    new_total = rest + llm / factor
    print(f"LLM ×{factor:g}，总耗时 {new_total:.3f} 秒，整体提速 {total/new_total:.2f} 倍")
```

换算结果为 1.18、1.38 和 1.44 倍。若不同环节有重叠，应该沿实际决定结束时间的路径重新计时。仅凭各环节累计耗时相加，会把并行的部分算两遍。

建议按以下顺序做对照。

1. 固定显卡、模型、参考录音、文本清单、采样策略和输出格式。将冷启动与预热后的结果分开，记录原始版本。
2. 只开启参考特征复用，分别测固定主播和每条请求换录音两种情况。计时从请求进入开始，避免漏算参考特征提取。
3. 分别测试 LLM 引擎、Flow 精度与批量。在线先测并发 1、2、4、8，离线按相近长度分组，减少补齐。每次只改一项。
4. 在线报告首包 P50、P95、播放中断率和整句耗时，离线报告每秒产出音频秒数、显存峰值与失败数。再用中文字符错误率、说话人相似度和同音量盲听检查人名、数字、重复、漏读和停顿。

如果实际使用的是 CosyVoice 3，请看[对应的独立测试表](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/runtime/triton_trtllm/README.Cosyvoice3.md#L62-L87)。同样叫声音复刻，模型版本、服务配置和参考材料不同，性能应分别验证。

<a id="cosykv"></a>

## 七、声音复刻补篇，如何优化 vLLM 的 KV 缓存插件

[第 04 期 · 播放全文或点选段落](../audio/index.html#cosykv) · [下载这期逐字稿](../audio/cosykv.txt) · 2026 年 12 月 26 日

“您的包裹已到站”和“您的包裹已签收”用同一位授权主播。前端可以复用整份参考录音的特征。到了语言模型，能复用的 KV 要从输入开头一块一块地核对。**先看第二句话实际命中了多少，再决定是否要写插件。**

本章讨论官方 CosyVoice 2/3 接 vLLM 的整句零样本推理，完整文本输入后可以流式输出音频。第 01 期提到的 FlashCosyVoice 使用自己的推理引擎，以下连接器配置适用于 vLLM V1。

### 1. 把复用分成三层

| 复用层 | 做法 | 可以省掉什么 |
| --- | --- | --- |
| 参考特征 | 用 `add_zero_shot_spk` 登记授权录音和对应文本，后续通过 `zero_shot_spk_id` 读取 | 重复提取参考语音 Token、说话人向量和参考频谱 |
| 本机自动前缀缓存（APC） | 让命中同一段开头的请求尽量落到同一引擎，在负载允许时复用显存里的完整块 | 已命中部分的预填充计算 |
| 外部 KV 连接器 | 只从主机内存或另一台机器取回本机缺少、能接上当前前缀且值得搬的块 | 显存淘汰后或跨实例访问时的重复计算 |

[官方整句输入代码](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/cosyvoice/llm/llm.py#L473-L513)依次拼接起始符、参考文字、**目标文字**、任务标记和参考语音符号。目标文字分叉后，后续各层的注意力状态会受不同上下文影响。即使后面是同一段参考语音，也不能跳过差异，按音色编号直接拼回旧 KV。不要为了提高命中率擅自调整模型训练时约定的输入顺序。

参考特征可以按租户、授权音色版本、录音与参考稿内容、模型与预处理版本区分。更换录音或撤销授权时同步失效。源码见[登记入口](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/cosyvoice/cli/cosyvoice.py#L69-L78)和[前端取用](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/cosyvoice/cli/frontend.py#L168-L189)。

### 2. 先验证向量输入能不能命中

CosyVoice [创建引擎时启用向量输入](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/cosyvoice/cli/model.py#L281-L289)，提交的是 `prompt_embeds`。这里有个版本差异。

- [vLLM 0.11.0 的 V1 参数处理](https://github.com/vllm-project/vllm/blob/v0.11.0/vllm/engine/arg_utils.py#L1540-L1558)在这条生成路径启用向量输入时会关闭自动前缀缓存。仅添加 `enable_prefix_caching=True` 不能解决这个问题。
- [vLLM 0.35.0 的块标识逻辑](https://github.com/vllm-project/vllm/blob/v0.35.0/vllm/v1/core/kv_cache_utils.py#L650-L712)已纳入每块的实际输入向量，并结合[之前的块标识](https://github.com/vllm-project/vllm/blob/v0.35.0/vllm/v1/core/kv_cache_utils.py#L747-L777)。这是源码对照，尚未验证该版本与特定 CosyVoice 模型、依赖及显卡的兼容性。

先查启动日志和生效配置。在同一实例上串行跑一条足够长的固定输入，再原样重复，然后只换目标文案。可以在 [CosyVoice 处理引擎结果的循环](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/cosyvoice/llm/llm.py#L517-L522)中，按请求首次有效值记录 [`RequestOutput.num_cached_tokens`](https://github.com/vllm-project/vllm/blob/v0.35.0/vllm/outputs.py#L155-L182)。字段未提供时记为未知，逐步返回的累计值不要重复相加。完全重复也可能为生成首个输出而保留末尾重算，见[命中上限](https://github.com/vllm-project/vllm/blob/v0.35.0/vllm/v1/core/kv_cache_manager.py#L340-L356)。

### 3. 插件只补本机缺少的连续块

下面以 [vLLM 0.35.0 的连接器接口](https://github.com/vllm-project/vllm/blob/v0.35.0/vllm/distributed/kv_transfer/kv_connector/v1/base.py)为例。若只是想腾出显存，先用内置的 `OffloadingConnector` 做基线。需要自定义查找、准入或存储策略时，才实现 `KVConnectorBase_V1`。

在 [`load_vllm` 创建 `EngineArgs` 的位置](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/cosyvoice/cli/model.py#L281-L289)传入 `kv_transfer_config`。其中 `kv_connector` 填类名，`kv_connector_module_path` 填各进程都可导入的 Python 模块路径。负责读写两端的实例使用 `kv_role="kv_both"`。类的动态加载见[工厂代码](https://github.com/vllm-project/vllm/blob/v0.35.0/vllm/distributed/kv_transfer/kv_connector/factory.py#L108-L128)。

| 位置 | 接口 | 优化和正确性要求 |
| --- | --- | --- |
| 调度器查找 | `get_num_new_matched_tokens` | 从本机已有位置开始，只报告额外可读的连续长度。查找可能重复调用，避免在这里发起重复搬运 |
| 显存分配后 | `update_state_after_alloc`、`build_connector_meta` | 记录本轮目标块和外部对象的对应关系，批量交给执行进程 |
| 执行进程读取 | `start_load_kv`、`wait_for_layer_load` | 尽早发起异步拷贝，在使用对应层之前确认就绪。缺块后停止扩展命中 |
| 保存和回收 | `save_kv_layer`、`wait_for_save` | 优先写回高复用完整块。异步保存完成之前保留源块，避免显存被复用后读错数据 |

外部存储需要隔离租户和模型版本，核对适配器、精度、并行分片、层号、块大小与 KV 布局。使用包含上下文与真实输入向量的块标识，不能只看占位 Token 或说话人 ID。若已经承诺命中却加载失败，按连接器接口报告失败块。该版本的 [`kv_load_failure_policy`](https://github.com/vllm-project/vllm/blob/v0.35.0/vllm/config/kv_transfer.py#L107-L120) 默认值是 `fail`，要回退重算需明确设置 `recompute` 并验证错误恢复路径。

### 4. 用 35 个输入位置算一次

假设两条长请求从第 36 个位置开始不同，块长为 16。前 35 个位置里有 32 个能组成完整块。本机已有第一块，外部只需补第二块，也就是 16 个位置。余下 3 个相同位置与新内容落在同一块，随新内容重算。这里的块长是算例，实际值以引擎配置为准。

下面的 Python 小实验只模拟调度器的取舍。假定单一块布局、本机命中已对齐、还有未命中的后续输入，且可读列表已经按前缀顺序核对过每一块的身份。两个耗时参数分别代表重算和取回候选块在关键路径上的总耗时，单位为毫秒。

```python
def worthwhile_tokens(shared, local, block, readable, compute_ms, fetch_ms):
    assert block > 0 and 0 <= local <= shared and local % block == 0
    extra = 0
    for ok in readable:  # 从本机命中之后的第一块开始
        if not ok or local + extra + block > shared:
            break
        extra += block
    return extra if compute_ms > fetch_ms else 0

assert worthwhile_tokens(35, 16, 16, [True], 3, 1) == 16
assert worthwhile_tokens(35, 16, 16, [True], 2, 3) == 0
assert worthwhile_tokens(64, 16, 16, [False, True], 9, 1) == 0
```

### 5. 用首段声音验收

固定硬件、并发、输入分布和分块设置，分别测仅复用参考特征、再开本机 APC、再加外部连接器。各组都测冷启动与预热后的表现，并分开统计完全重复、同音色换稿、同稿换参考录音。记录命中位置数、实际搬运字节、传输等待、首个语音 Token、首段可播放音频的 P50 和 P95，以及每秒产出的音频时长。

如果同音色换稿几乎没有完整块命中，优先优化参考特征复用和批量解码。如果首个语音 Token 已经变快，首段音频仍然迟到，再检查声学模型积累语音 Token 的等待、声码器和输出缓冲。抽听时特别核对数字、停顿和音色，避免跨请求串音。本章没有用 GPU 实测加速倍数。

## 八、换成 Qwen3-TTS，只改一个字还能命中吗？

[收听语音博客第 05 期](../audio/index.html#qwen3kv) · [查看 Qwen3-TTS 的五组对照与插件评估](qwen3-tts-kv-cache.html)

同一个主播，今天读「二十五度」，明天读「二十六度」。参考录音的处理结果可以继续用。至于模型读到「二十」的计算能不能用，还取决于服务在什么时候、用哪些信息识别前缀。

在这次核对的 vLLM-Omni 语音接口里，Qwen3-TTS 把整段新稿算进了第一块使用的标识。只改句尾也会让第一块分开。做插件之前，先比较每个位置真正送进模型的输入，再用同音色换稿的首段播放延迟验证收益。配套笔记列出了现有配置可以做的实验，以及需要修改引擎才能做的跨副本复用。
