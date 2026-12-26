# CosyVoice 的 9 倍加速，快在哪儿？

[收听第 01 期](../audio/index.html#cosyvoice) · [下载 MP3](../audio/cosyvoice.mp3) · [逐字稿](../audio/cosyvoice.txt) · 2026 年 12 月 26 日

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
