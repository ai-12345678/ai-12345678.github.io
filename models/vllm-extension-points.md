# vLLM 扩展原理：两通电话同时识别，热词怎么才不会串？

[第 06 期文字与朗读](../audio/index.html#vllmext) · [学习路线](ai-dsp-algorithms-roadmap.html) · [上一期的 Qwen3-TTS 缓存实验](qwen3-tts-kv-cache.html)

乘客甲说「导航到云西路」，乘客乙说「导航到云溪路」。两个虚构地名读音相同。甲提供了偏向「西」的词表，乙没有。**最有价值的测试是让甲先结束，再让一个没带词表的请求接替甲的位置。** 如果第三个人仍被偏向「西」，即使甲的识别率提高了，这个版本也不能上线。

这里用 [vLLM v0.36.0](https://github.com/vllm-project/vllm/releases/tag/v0.36.0) 的源码解释扩展位置。加载实验在 CPU 上单独执行，算分例子用两个虚构候选，未运行完整推理引擎或测量 GPU 性能。真实语音模型还要确认当前部署的解码路径支持相应处理器。

## 1. 一条请求到底在哪里变了？

在常见的 V1 多进程服务里，接收参数、安排批次和执行模型分属不同的代码路径。先想清楚要观察的结果，再选位置。

| 要改变的行为 | 入口或组件 | 检查方法 |
| --- | --- | --- |
| 为可用的模型架构增加一种实现 | 通用插件组 `vllm.general_plugins`，在注册函数里调用 `ModelRegistry.register_model` | 在实际运行的 Python 环境检查入口、架构名和类路径 |
| 只给当前请求的候选符号加分 | 自定义 logits 处理器，按请求传配置 | 混批后调换行顺序，再复用已释放的槽位 |
| 在前端加 HTTP 路由 | `vllm.endpoint_plugins`，此版要求显式允许插件名 | 在 API 服务进程检查路由与支持的任务 |
| 为池化模型定制输入或输出 | `vllm.io_processor_plugins` | 核对模型类型和池化结果，普通生成请求另看对应处理路径 |
| 引入其他设备平台或单独上报指标 | `vllm.platform_plugins` 或 `vllm.stat_logger_plugins` | 检查所用平台、进程和指标计数，避免重复上报 |
| 从外部取回已计算的 KV | `KVTransferConfig` 配置连接器 | 对比本地已有长度、可取回的连续长度、实际等待和输出 |
| 提高并发容量或容纳更大模型 | 数据并行、张量并行、流水线并行 | 固定负载测吞吐、尾延迟、跨卡通信和显存 |

接口进程负责请求校验和输入处理。引擎核心中的调度器逐步选择要运行的请求并管理 KV 块。工作进程加载权重，执行前向计算。把词表编号写进接口日志，只证明它到达了入口。还需要在解码侧确认编号、所在请求和实际加分的候选。

[多进程架构与调度](https://github.com/vllm-project/vllm/blob/v0.36.0/docs/design/arch_overview.md#L71-L150) · [插件类别和用途](https://github.com/vllm-project/vllm/blob/v0.36.0/docs/design/plugin_system.md) · [进程与加载限制](https://github.com/vllm-project/vllm/blob/v0.36.0/vllm/plugins/__init__.py#L18-L134)

## 2. 从安装 Python 包到执行注册函数

Python 包把入口组、入口名和函数地址写进安装元数据。vLLM 的通用加载器查询这一组入口，按名称过滤后加载函数并调用。同一个进程有加载标记，另一台机器或新启动的解释器有自己的状态。注册函数仍应允许重复调用。

例如下面这段**架构注册示意**把模型配置里的架构名映射到一个类。类、权重加载和前向计算需要自己实现。字符串形式让框架能按需导入，降低父进程因提前导入模型而初始化 CUDA 的风险。实际项目要确认同名架构确实归自己所有。

```python
def register():
    from vllm import ModelRegistry
    if "CitySpeechForGeneration" not in ModelRegistry.get_supported_archs():
        ModelRegistry.register_model(
            "CitySpeechForGeneration", "city_speech.model:CitySpeechForGeneration"
        )
```

[模型注册表与延迟导入](https://github.com/vllm-project/vllm/blob/v0.36.0/vllm/model_executor/models/registry.py#L1325-L1368)

### 只跑加载器的 CPU 实验

在一个新目录里新建 `pkg` 文件夹。以下探针只计数，不导入模型。准备 `pkg/pyproject.toml`。

```toml
[build-system]
requires = ["setuptools>=64"]
build-backend = "setuptools.build_meta"

[project]
name = "fm-entry-demo"
version = "0.1.0"

[project.entry-points."vllm.general_plugins"]
fm_probe = "fm_probe:register"

[tool.setuptools]
py-modules = ["fm_probe"]
```

在 `pkg/fm_probe.py` 里写入计数函数。

```python
import os
calls = 0

def register():
    global calls
    calls += 1
    print("register", os.getpid(), calls)
```

把下面的 `check.py` 放在 `pkg` 的上一级。在独立测试进程里，用一个模拟模块提供允许加载的插件名。实际的入口扫描、过滤和加载都走该版本的原始模块。这里只测单个允许名称，未覆盖完整环境变量解析。

```python
import importlib.util, os, sys, types

v = sys.modules["vllm"] = types.ModuleType("vllm")
v.envs = sys.modules["vllm.envs"] = types.ModuleType("vllm.envs")
v.envs.VLLM_PLUGINS = [os.environ["VLLM_PLUGINS"]]
spec = importlib.util.spec_from_file_location("loader", "plugins.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
mod.load_general_plugins()
mod.load_general_plugins()
import fm_probe
print("count", fm_probe.calls)
assert fm_probe.calls == int("fm_probe" in v.envs.VLLM_PLUGINS)
```

在 `check.py` 所在目录，下载并检查[固定版本的加载器](https://github.com/vllm-project/vllm/blob/v0.36.0/vllm/plugins/__init__.py)，然后运行。

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install --no-deps --target lib ./pkg
curl -fLsS https://raw.githubusercontent.com/vllm-project/vllm/v0.36.0/vllm/plugins/__init__.py -o plugins.py
for name in fm_probe fm_probe other; do
    VLLM_PLUGINS="$name" PYTHONPATH=lib python check.py
done
```

实测三个独立进程分别输出 `count 1`、`count 1`、`count 0`。每个进程都调用了两次加载函数。这个结果足以解释为什么主进程成功加载，不能证明所有 worker 都已装好插件。生产镜像要逐个核对发行包版本、入口名和模块可导入性。排查时留意允许名单会影响同组其他插件。

## 3. 热词该绑在哪儿？

如果现有模型已经可以转写，优先确认目标版本与模型后端的候选分数处理器能否参与这次生成。以本版 Model Runner V2 的接口为例，服务启动时用 `--logits-processors 模块路径:类名` 或 `vllm.logits_processors` 入口加载类。单条请求只传数据。下列 JSON 是要合入现有 `/v1/completions` 请求体的**自定义字段示意**。

```json
{"vllm_xargs": {"lexicon_id": "west-v1", "bias": 0.4}}
```

`vllm_xargs` 会进入 `SamplingParams.extra_args`。这两个键由示例自行约定。没有实现并启用相应处理器时，传这段 JSON 不会自动得到热词功能。词表应预先登记在服务端，并校验请求是否有权使用。

1. 用 `validate_params` 检查词表编号和有限的加分范围。
2. 在 `add_request(req_idx, sampling_params)` 中重设该槽位的所有状态。新请求不带热词也要写回禁用值。需要时在 `apply_staged_writes` 中同步设备侧状态。
3. 在 `apply(logits, ctx)` 里按 `ctx.expanded_idx_mapping` 找这一行所属的槽位。行序随调度变化，推测解码时同一请求可能占多行。多 token 词还要按每行对应的历史位置匹配，不能只看槽位。
4. 只对匹配的后续 token 加有限分数。真实实现应使用模型的分词器构建前缀树，验证跨 token 边界、完整词命中、前缀失败和重复加分。下例仅展示槽位隔离。

```python
# 两列代表“溪”和“西”。这里只演示最高分选择，不依赖显卡。
bias = {7: 0.4, 2: 0.0}

def choose(mapping):
    return ["西" if 2.8 + bias[slot] > 3.0 else "溪" for slot in mapping]

assert choose([7, 2]) == ["西", "溪"]
assert choose([2, 7, 7]) == ["溪", "西", "西"]
bias[7] = 0.0  # 新请求接手，未带词表
assert choose([7, 2]) == ["溪", "溪"]
```

上线验收至少有带词表、空词表、同音反例三组。统计目标词召回、错误触发数、普通句字错率、混批串扰次数和延迟。实际的 ASR 模型可能使用专门的解码器，不能由兼容接口名称推断这些钩子一定会被调用。

[分数处理器的接口和装载方式](https://github.com/vllm-project/vllm/blob/v0.36.0/docs/features/custom_logitsprocs.md) · [请求参数](https://github.com/vllm-project/vllm/blob/v0.36.0/docs/features/custom_arguments.md) · [Completions 参数传递](https://github.com/vllm-project/vllm/blob/v0.36.0/vllm/entrypoints/openai/completion/protocol.py#L407-L438)

## 4. 复用前缀时，连接器要和谁配合？

先用普通全注意力、连续前缀复用的情况做判断。相同文本若对应不同的音频输入、模型版本或适配器，未必有相同的计算状态。先证明输入相容，再看能取回多少块。

| 步骤 | 调度侧或工作侧的职责 |
| --- | --- |
| 查询 | `get_num_new_matched_tokens` 只报告本地已有部分之后可用的新增连续长度，以及是否异步加载 |
| 分配 | `update_state_after_alloc` 记录块分配，`build_connector_meta` 生成给工作侧的元数据 |
| 取回 | `start_load_kv` 发起加载，需要逐层等待时用 `wait_for_layer_load` |
| 写出 | 按连接器实现用 `save_kv_layer`、`wait_for_save` 等管理写出和缓冲区生命周期 |

假设每块 16 个位置，本地有第 1 块，外部有第 2、4 块。第 3 块缺失时，可多取 16 个位置。若查询 2 毫秒、搬运等待 7 毫秒，重算只需 6 毫秒，在都不能重叠的假设下本次净增 3 毫秒。这些是算例。真实对照要记录无法被计算掩盖的等待时间、首个 token 或首段可播放音频的延迟、端到端耗时和输出一致性。

外部类可由 `kv_connector_module_path` 和 `kv_connector` 选定，`kv_role` 配置角色。此处走连接器工厂，不能把通用模型注册函数直接拿来搬缓存。不同缓存类型、滑动窗口及多阶段语音模型有额外条件。

[前缀缓存设计](https://github.com/vllm-project/vllm/blob/v0.36.0/docs/design/prefix_caching.md) · [连接器工厂](https://github.com/vllm-project/vllm/blob/v0.36.0/vllm/distributed/kv_transfer/kv_connector/factory.py#L112-L135) · [V1 连接器接口](https://github.com/vllm-project/vllm/blob/v0.36.0/vllm/distributed/kv_transfer/kv_connector/v1/base.py#L449-L510) · [调度侧的连续前缀约束](https://github.com/vllm-project/vllm/blob/v0.36.0/vllm/distributed/kv_transfer/kv_connector/v1/base.py#L653-L722)

## 5. 真正的瓶颈是排队时

一张卡能容纳完整的稠密模型时，可以先用数据并行副本分摊请求。单卡放不下时，张量并行拆分层内计算，流水线并行把不同层分到不同的阶段。选型取决于显存、卡间通信、每个请求的输入长度与到达速率。对比单卡和多卡时，同时报告单位时间完成的音频秒数、请求失败率、首包与整句的 P95 延迟。吞吐提高不保证单条录音更快。

[并行与扩容](https://github.com/vllm-project/vllm/blob/v0.36.0/docs/serving/parallelism_scaling.md) · [数据并行部署](https://github.com/vllm-project/vllm/blob/v0.36.0/docs/serving/data_parallel_deployment.md)

**自测**　第三位乘客没带词表，为什么还可能输出「西」？先与完全关闭处理器的基线对齐。若仅复用槽位时发生变化，检查接入时有没有清空偏置。若只在混批后变化，检查行到槽位的映射。若基线也输出「西」，需要回到音频、模型和上下文本身。
