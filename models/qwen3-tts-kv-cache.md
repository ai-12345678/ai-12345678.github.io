# Qwen3-TTS 声音克隆的 vLLM 缓存优化与插件评估

[收听语音博客第 05 期](../audio/index.html#qwen3kv) · [回看第 04 期的 KV 连接器原理](cosyvoice-inference-speed.html#cosykv)

> 早上好，今天北京的最高气温是二十**五**度。
>
> 早上好，今天北京的最高气温是二十**六**度。

假设两条播报都用同一段已授权的主播录音。**先复用这段录音提取出的特征，再评估能不能省掉模型反复读开头的时间。** 在本次核对的语音接口里，改一个字就会改变整条请求的缓存标识。先建远端 KV 仓库，对这两条请求的前缀匹配没有帮助。

本文采用 Qwen3-TTS 12Hz Base 完整声音克隆模式（ICL），讨论 vLLM-Omni 的普通 `POST /v1/audio/speech` 请求，输入一次提交，输出可以流式返回。代码依据是 [Qwen3-TTS 的 022e286](https://github.com/QwenLM/Qwen3-TTS/tree/022e286b98fbec7e1e916cb940cdf532cd9f488e) 和 [vLLM-Omni 的 de8cf30](https://github.com/vllm-project/vllm-omni/tree/de8cf30755ae6e766709d66e2c35c9698f99f565)。换版本、换适配器或改成增量送字时，先重新核对输入和缓存标识。以下只跑了标识函数的 CPU 对照实验。模型性能和插件收益留待 GPU 压测。

## 一、同一段录音可以省掉哪些计算

| 处理环节 | 可以留下什么 | 换新稿后还要做什么 |
| --- | --- | --- |
| 处理参考录音 | 说话人向量 `ref_spk_embedding`、参考语音编码 `ref_code`，以及匹配的参考稿 `ref_text` | 校验录音、授权、参考稿和模型版本。命中时可跳过相应的音色提取和编码 |
| Stage 0 · Talker 预填充 | 模型读完一段输入后，每层注意力留下的键和值（KV），以及 Omni 需要的配套输出 | 只跳过已经核实、引擎可以匹配的连续完整前缀块 |
| Stage 0 · 生成语音编码 | 当前请求已有的上下文服务于下一步生成 | 继续生成新稿的语音编码。不能把上次的后半句接上来 |
| Stage 1 · Code2Wav | 接收语音编码并还原波形 | 等到足够的编码，解出首段声音。这里保持前缀缓存关闭 |

**使用官方 Python 包时**，可把 `create_voice_clone_prompt` 放在登记音色的步骤，后续调用 `generate_voice_clone` 时传入 `voice_clone_prompt`。固定 `x_vector_only_mode=False` 并提供匹配的参考稿。切成 `True` 只用说话人向量，会改变克隆条件，应该另做音质对照。[官方复用示例](https://github.com/QwenLM/Qwen3-TTS/blob/022e286b98fbec7e1e916cb940cdf532cd9f488e/README.md#L243-L288)

**使用 vLLM-Omni 服务时**，先检查每个推理副本的参考特征缓存。录音标识有效且缓存未被淘汰时，能复用语音编码和说话人向量。服务仍可能传递波形，不能只看请求体大小判断是否命中。可按音色优先路由到已有缓存的副本，同时限制队列等待。换录音要换版本，同一 URL 覆盖内容尤其容易误用旧录音。[请求适配器](https://github.com/vllm-project/vllm-omni/blob/de8cf30755ae6e766709d66e2c35c9698f99f565/vllm_omni/entrypoints/openai/tts_adapters/qwen3_tts.py#L739-L761) · [工作进程的特征复用](https://github.com/vllm-project/vllm-omni/blob/de8cf30755ae6e766709d66e2c35c9698f99f565/vllm_omni/model_executor/models/qwen3_tts/prompt_embeds_builder.py#L1655-L1711) · [语音接口参数](https://docs.vllm.ai/projects/vllm-omni/en/latest/serving/speech_api/)

## 二、为什么句尾一换，第一块就对不上

先分开看两个问题。**模型在哪个位置开始看到不同的输入？引擎又从哪一块开始判定两条请求不同？** 两者可能相距很远。

### 模型实际读到了什么

参考录音说的是「欢迎收听今天的天气预报」，新稿是「早上好，今天北京……」。在完整克隆模式下，文本序列由参考稿、新稿和结束标记组成，语音一侧有起始标记及参考语音编码。

| `non_streaming_mode` | 输入如何排列 | 换新稿时的影响 |
| --- | --- | --- |
| `False`，Base 默认 | 两侧按位置相加。文字较长时，余下文字在后续解码中使用。文字较短时补齐 | 如果参考稿先用完，新稿的开头就可能与参考语音编码重叠。若改动只落在后续文本，预填充输入也可能完全相同 |
| `True` | 先放完整文字，再放参考语音编码，另一侧分别补齐 | 新稿在参考语音编码之前。文字一旦分叉，后面的语音编码即使相同，也带着不同的上文 |

这里控制的是模型的输入排列。HTTP 是否边生成边返回由另一个参数 `stream` 控制。不要为了增加公共前缀而擅自调换输入顺序。[原始模型实现](https://github.com/QwenLM/Qwen3-TTS/blob/022e286b98fbec7e1e916cb940cdf532cd9f488e/qwen_tts/core/models/modeling_qwen3_tts.py#L1968-L2019) · [Omni 的对齐与相加](https://github.com/vllm-project/vllm-omni/blob/de8cf30755ae6e766709d66e2c35c9698f99f565/vllm_omni/model_executor/models/qwen3_tts/prompt_embeds_builder.py#L1315-L1363)

### 引擎为什么提前分开两条请求

1. [Qwen3-TTS 适配器](https://github.com/vllm-project/vllm-omni/blob/de8cf30755ae6e766709d66e2c35c9698f99f565/vllm_omni/entrypoints/openai/tts_adapters/qwen3_tts.py#L757-L761) 先提交 `[1] * ph_len` 作为占位 ID。真正的输入向量稍后生成。相同长度的占位序列无法区分稿件或音色。
2. [conditioning_cache_salt](https://github.com/vllm-project/vllm-omni/blob/de8cf30755ae6e766709d66e2c35c9698f99f565/vllm_omni/entrypoints/openai/tts_adapters/base.py#L62-L135) 根据整段 `request.input`、语言、音色、参考稿、录音标识和布局等条件生成附加标识。[服务端](https://github.com/vllm-project/vllm-omni/blob/de8cf30755ae6e766709d66e2c35c9698f99f565/vllm_omni/entrypoints/openai/serving_speech.py#L394-L404) 还会把客户端给的 `cache_salt` 和它组合起来。固定客户端参数不能消除新稿的区别。
3. [vLLM 的自动前缀缓存](https://docs.vllm.ai/en/latest/design/prefix_caching/) 把 `cache_salt` 纳入第一块的标识，后续块还要继承前一块的标识。于是「五」改成「六」就会让这两条请求从第一块分开。原句重播也要满足块长、缓存仍在、版本及运行配置相容等条件才有机会命中。

## 三、用五组输入复现缓存标识的变化

把基准句与下面五个变体分别比较。录音 A 和 B 只用不同的字符串模拟标识，实验不加载真实录音、模型或 GPU。

| 与基准请求相比 | 标识相同吗 | 能说明什么 |
| --- | --- | --- |
| 原句重播，所有条件相同 | 是 | 匹配的必要条件成立 |
| 「二十五」换成「二十六」 | 否 | 只改句尾也会分开 |
| 「早上好」换成「晚上好」 | 否 | 换开头会分开 |
| 原稿不动，录音 A 换成 B | 否 | 两个参考音源被区分 |
| 原稿原录音，只换输入排列 | 否 | 两种布局被区分 |

下面用 Python 3.10 或更高版本复现。在上述固定提交的 vLLM-Omni 源码根目录，用临时目录保存单独取出的函数和脚本。`salt_only.py` 只包含标准库导入和该版本原函数。换版本时应先核实函数边界。

```bash
test "$(git rev-parse HEAD)" = de8cf30755ae6e766709d66e2c35c9698f99f565 || exit 1
work=$(mktemp -d)
{
  echo 'import hashlib'
  git show HEAD:vllm_omni/entrypoints/openai/tts_adapters/base.py | sed -n '62,135p'
} > "$work/salt_only.py"
cd "$work"
```

在该临时目录将以下代码保存为 `cache_probe.py`，运行 `python3 cache_probe.py`。

```python
from types import SimpleNamespace
from salt_only import conditioning_cache_salt

line = "早上好，今天北京的最高气温是二十五度。"

def key(text=line, ref="A", layout=False):
    req = SimpleNamespace(
        input=text, task_type="Base", language="Chinese", voice=None,
        ref_audio="recording-" + ref, ref_text="欢迎收听今天的天气预报。",
        instructions=None, x_vector_only_mode=False, speaker_embedding=None,
    )
    params = {"ref_audio_cache_key": ref, "non_streaming_mode": [layout]}
    return conditioning_cache_salt(req, params)

cases = [key(), key(line.replace("五", "六")), key(line.replace("早", "晚")),
         key(ref="B"), key(layout=True)]
print([k == key() for k in cases])
assert len(set(cases)) == 5
```

本次输出为 `[True, False, False, False, False]`。这些布尔值只比较标识，不能换算成线上命中率或加速倍数。

## 四、先量公共前缀，再动插件

**先做一个只记录、不复用的版本。** 在隔离的测试副本上，选取同一音色的成对请求，在 Talker 完成输入构造后、进入预填充前比较有效输入位置。只保存首个分歧位置、可组成的块数和耗时。不要在生产日志里写入原音频、说话人向量、原始稿件或整块 KV。

### 第一步，算出理论上限

用相同模型、权重、精度、输入布局和注意力规则，对齐每个位置的真实输入、位置编号及其可见上下文。遇到第一处不同立即停止。即使后面的语音编码又变得相同，也不能跳过中间的差异。在单一全注意力分组、按完整块匹配、后面还有待计算位置的条件下，若前 50 个位置相同，块长为 16，最多有 48 个位置可以作为候选。

| 块 | 位置，从 1 起算 | 假设新的匹配方案已获验证 |
| --- | --- | --- |
| 1 | 1 到 16 | 已在本机，直接用 |
| 2、3 | 17 到 48 | 两块连续且外部都可读，才考虑取回 32 个位置。如果第 2 块缺失，到第 1 块为止 |
| 4 | 49 到 64 | 第 51 个位置改变，整块和后续输入重算 |

50 指模型输入位置数，和汉字数、录音帧数都不等价。这个表是设计示例。**现有整句标识不同的两条请求，原生缓存依然从第 1 块就分开。** 若真实输入连一个公共完整块都凑不出，就可以在这里停下。

### 第二步，让调度器有依据识别每一块

这一步需要改接入层和引擎。现有调度器查找缓存时只拿到了占位 ID，等工作进程构造真实向量才知道答案就太晚了。

1. **提前准备。** 在进入调度器前准备可验证的分词结果、音色版本、参考编码与位置对齐信息。按租户和授权范围隔离，绑定模型、适配器、分词器、音频处理版本、精度和并行布局。无法确定输入时保持原有隔离并重新计算。
2. **按块匹配。** 在隔离范围内，每块标识由前一块标识和本块所有实际条件共同决定。包括文本、各组语音编码、说话人向量对应的版本、填充、位置及注意力规则。用真实向量逐块核对候选映射，证明前缀等价后再启用读取。不能删掉现有保护，只用主播名或占位 ID 查表。
3. **每次重建新稿的状态。** 留到解码阶段的文字、当前生成进度和输出缓冲都归本条请求。即使两个预填充前缀完全一样，也要从当前请求取剩余文字。用「五」和「六」验证这一点。

### 第三步，确认外部读取是否受支持

[示例部署配置](https://github.com/vllm-project/vllm-omni/blob/de8cf30755ae6e766709d66e2c35c9698f99f565/vllm_omni/deploy/qwen3_tts.yaml#L75-L130) 里两个阶段的 `enable_prefix_caching` 都为 `false`。做本机对照时，只把 `stage_id: 0` 的这一项改为 `true`。`stage_id: 1` 保持 `false`。先检查生效配置，避免在命令行全局打开。

**当前有明确的兼容限制。** 这一版 Omni 会拒绝同时启用本机前缀缓存和普通 `kv_consumer` 或 `kv_both` 连接器。文档中的 Mooncake 例外限于特定的 Qwen3-Omni Thinker 配置，不能套到 Qwen3-TTS Talker。Talker 有延后写入的 `codes.audio` 数据，外部搬回 KV 后还得确保命中位置对应的配套输出可用。两个阶段之间传递语音编码的共享内存连接器也不能代替 KV 连接器。[兼容矩阵与原因](https://github.com/vllm-project/vllm-omni/blob/de8cf30755ae6e766709d66e2c35c9698f99f565/docs/design/feature/prefix_caching.md#L252-L293) · [初始化校验](https://github.com/vllm-project/vllm-omni/blob/de8cf30755ae6e766709d66e2c35c9698f99f565/vllm_omni/core/prefix_cache/group_view.py#L132-L147) · [Talker 的缓存行为](https://github.com/vllm-project/vllm-omni/blob/de8cf30755ae6e766709d66e2c35c9698f99f565/vllm_omni/model_executor/models/qwen3_tts/qwen3_tts_talker.py#L216-L233)

若本机试验已证明复用有价值，且跨副本的相同前缀足够多，才考虑开发适配。下表用 vLLM v0.35.0 的 [V1 调度器接口](https://github.com/vllm-project/vllm/blob/v0.35.0/vllm/distributed/kv_transfer/kv_connector/v1/base.py#L580-L677) 和 [工作进程接口](https://github.com/vllm-project/vllm/blob/v0.35.0/vllm/distributed/kv_transfer/kv_connector/v1/base.py#L397-L500) 说明分工，具体签名以部署时配套的版本为准。

| 接口 | 插件要做的事 | 必须通过的测试 |
| --- | --- | --- |
| `get_num_new_matched_tokens` | 只报告本机已算部分之后可取回的连续完整前缀。多次查询保持无副作用 | 不能重复计数，不能跨过缺块。预估读取比重算慢就返回零命中 |
| `update_state_after_alloc`、`build_connector_meta` | 将已分配的本地块与外部键、层、分片、布局和配套输出版本对应 | 请求取消后不向复用过的块写入旧内容 |
| `start_load_kv`、`wait_for_layer_load` | 异步加载，让传输与独立计算重叠。配套输出和依赖层准备好后才能消费 | 模拟缺块、超时、版本不匹配。按接口报告失败，验证重算或明确失败，不能拿残缺状态继续播报 |
| `save_kv_layer`、`wait_for_save` | 优先保存经常重复的完整块。保留源块直到异步保存完成，配套数据齐全才对外可见 | 并发写回、淘汰和重启后，老录音不能冒充新版本 |

## 五、用首段可播放音频决定是否继续

以「同音色换稿」为主场景。每轮混入完全相同的重播、开头就不同的自由文案、同稿换音色三类对照。额外用同名音色重新登记、不同租户和请求取消测试隔离。先单副本，再增加副本数。每轮固定 GPU、模型、精度、采样配置、首段分块、输入分布与并发，分开统计冷启动与预热后数据。

| 轮次 | 只改变一件事 | 看结果后怎么决定 |
| --- | --- | --- |
| A · 参考特征 | 记录首次处理和已预热的区别，两个阶段均关闭前缀缓存 | 如果同一录音仍重复编码，先修复缓存键、淘汰或路由 |
| B · 本机前缀 | 保留 A 的特征缓存，只给 Talker 打开前缀缓存 | 重播能命中而换稿不能，回到第 3 节核对标识。重播也不命中则检查长度和缓存驻留 |
| C · 按块匹配原型 | 先旁路统计，再在测试副本验证逐块等价和本机读取 | 对比 B，确认换稿时的有效命中位置、预填充耗时和首段延迟都改善 |
| D · 跨副本原型 | 只有完成兼容改造后才加入外部读取 | 对比 C，确认跨副本复用增加的收益覆盖查询、搬运、同步和写回成本 |

**计时要到播放器。** 从客户端发出请求计到收到并解码出首段可播放的 PCM。单独记录排队、参考特征提取、预填充、首个语音编码、攒齐首个编码块、波形解码与网络交付的时间点。收到 HTTP 响应头或 WAV 文件头都不能停表。各环节可能重叠，要看实际阻塞播放的部分。

假设重算候选块需要 8 毫秒，取回这些块在关键路径上多耗 6 毫秒，本次命中只省 2 毫秒。若只有一半请求命中，另一半每次查空还花 1 毫秒，平均每次只省 0.5 毫秒。这个均值不能推出 P95，必须用每条请求的实测首段延迟重新统计。

每组记录首段延迟的 P50、P95、P99、每秒产出的音频秒数、显存峰值、错误率和命中位置数。回听变化的数字、音色和停顿，用转写核对数字并辅以人工抽听。若只改善原句重播，先保留参考特征缓存。若首个编码变快而首段声音没提前，去看分块等待和波形解码。**只有换稿场景的首段 P95 稳定下降，吞吐和音质达到预先约定的要求，且没有串音、错读或越权复用，才考虑上线。**
