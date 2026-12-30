# 语音博客 · AI 工程早报

[阅读与实时朗读](https://ai-12345678.github.io/audio/) · [进入已有播客频道](https://ai-morning-fm.kaedai505.chatgpt.site/)

网页打开时只加载文字。点击「播放全文」或任意一段，Edge TTS 会用普通话云扬朗读当前段落，播放器在内存里预取下一段。支持暂停、继续、上下段和跟随朗读。切换专题会停止播放。

完整节目沿用 chatgpt.site 上「AI 工程早报」的专属订阅。已经订阅的听众直接在播客 App 刷新即可。频道首页需要已有的专属链接。离线、锁屏和倍速收听请使用播客 App。

## 专题

| 期数 | 文字与实时朗读 | 配套笔记 |
| --- | --- | --- |
| 15 | [本地回环地址有哪些？127.0.0.150 也指向本机吗？](https://ai-12345678.github.io/audio/#loopback) | [回环地址速查与同端口示例](../network/loopback.md) |
| 14 | [ESP32-S3 术语听读｜录音灯亮了，麦克风就录到声音了吗？](https://ai-12345678.github.io/audio/#esp32signals) | [27 个术语与芯片、模组、开发板实物对照](../speech/esp32-signals.md) |
| 13 | [Qwen3-1.7B｜“我在北”之后，模型怎么学会预测“京”？](https://ai-12345678.github.io/audio/#qwen3math) | [37 组术语、逐层公式与反传实验](../models/qwen3-math.md) |
| 12 | [ESP32 音频播放｜功放已经使能了，喇叭为什么没声？](https://ai-12345678.github.io/audio/#esp32audio) | [13 个术语与排障表](../speech/esp32-audio-playback.md) · [互动练习台](https://ai-12345678.github.io/audio/esp32-practice.html) · [通用 AI 学习教练](../agents/ai-learning-coach.md) |
| 11 | [背光亮了，为什么没有画面？｜I²C 扩展引脚、使能、片选与高阻态](https://ai-12345678.github.io/audio/#displaybus) | [接线、启动与红屏测试](../speech/display-bus.md) |
| 10 | [FreeRTOS 最小知识集｜按下停止键，故事怎么还在播？](https://ai-12345678.github.io/audio/#rtoswords) | [65 组术语与启动交接](../speech/freertos-words.md) |
| 09 | [ESP-IDF 术语听读｜UART 为什么叫串口？拆开讲懂 55 个词](https://ai-12345678.github.io/audio/#idfwords) | [55 个术语速查](../speech/esp-idf-words.md) |
| 08 | [ESP-IDF 最小知识集｜麦克风有应答，为什么录不到声音？](https://ai-12345678.github.io/audio/#espidf) | [源码入口与三次实验](../speech/esp-idf-minimum.md) |
| 07 | [ALSA 批量收音实测｜播了 32 条，录下的片段识别准吗？](https://ai-12345678.github.io/audio/#alsabatch) | [批量收音、切句与逐句评分](../speech/alsa-batch-asr.md) |
| 06 | [vLLM 扩展原理｜两通电话同时识别，热词怎么才不会串？](https://ai-12345678.github.io/audio/#vllmext) | [插件加载、解码热词与多卡扩容](../models/vllm-extension-points.md) |
| 05 | [Qwen3-TTS 声音克隆｜只改一个字，vLLM 的 KV 缓存还能用吗？](https://ai-12345678.github.io/audio/#qwen3kv) | [五组对照与插件评估](../models/qwen3-tts-kv-cache.md) |
| 04 | [CosyVoice 补篇｜用 vLLM 的 KV 缓存加速声音复刻](https://ai-12345678.github.io/audio/#cosykv) | [第七章 · KV 连接器](../models/cosyvoice-inference-speed.md#cosykv) |
| 03 | [视频模型早报｜阿里、快手、字节，十秒短片怎么选？](https://ai-12345678.github.io/audio/#video20261226) | [三家模型与试拍方法](../models/video-models-20261226.md) |
| 02 | [从通电到开口，谁启动了 FreeRTOS？](https://ai-12345678.github.io/audio/#freertos) | [启动流程](../speech/freertos-esp32s3-boot.md) |
| 01 | [CosyVoice 的 9 倍加速，快在哪儿？](https://ai-12345678.github.io/audio/#cosyvoice) | [推理加速](../models/cosyvoice-inference-speed.md) |

## 每次新增语音博客的流程

1. **先定稿。** 查阅一手资料，用生活里的例子解释技术问题。正文按口语写，自然分段。代码、命令和来源写入相应主题的 Markdown 笔记。只使用可公开的内容。
2. **一份稿件供两处使用。** 在 [episodes.json](episodes.json) 开头添加一期，沿用现有字段。期号递增，发布时间使用北京时间（UTC+8）。选唯一的短标识 `slug`，用小写字母开头，限 24 个小写字母或数字。每期 1 至 12 章，每段独占一个数组元素，最多 360 字，不含换行。配有离线练习的专题可在 `practice` 中填写本目录的独立 HTML 文件名（小写字母开头，文件名以 `-practice.html` 结束）。章节的 `start` 可省略，仅在已知音频时间时填写实测秒数。已发布节目的标识、日期和段落顺序应保持稳定。
3. **先发布到原订阅。** 使用「AI 工程早报」站点中与线上版本一致的 `studio/blog.py` 和 `studio/produce.py`。在仓库外的临时目录生成带章节的完整节目。默认使用微软云扬 `zh-CN-YunyangNeural`，语速 -6%。抽听并检查章节、读音和时长。用专题发布功能写入原频道，保留每日早报、历史节目和订阅地址。仅对同意公开朗读的稿件使用此流程。
4. **同步发布文字。** 更新上表、配套笔记和学习路线。构建脚本按同一份稿件生成每期 TXT，在 `/audio/` 仅发布 HTML、CSS、JS、JSON 和 TXT。本仓库不提交节目音频、封面、波形、制作缓存、独立 RSS 或私密链接。
5. **验收两处结果。** 核对专题在原订阅中出现且校验值一致。检查 GitHub Pages 构建与线上文章链接，确认首次打开没有语音请求，点播放后才有声音，抽查第一段、跨章、暂停续听、切换节目和末段结束。若口播稿修订涉及已发布内容，先确认两处版本一致，避免网页和朗读错段。

### 制作命令

在站点源码目录外准备 Python 3.11+、`edge-tts==7.4.2`、`mutagen==1.47.0`、FFmpeg 和 ffprobe。以下命令使用站点源码中的工具。变量 `STUDIO` 指向其 `studio` 目录，`REPO` 指向本仓库，`SLUG` 是新一期标识，`WORK` 为仓库外的临时目录。

```bash
python "$STUDIO/blog.py" render "$REPO/audio/episodes.json" "$SLUG" "$WORK/$SLUG.mp3"
python "$STUDIO/blog.py" test "$REPO/audio/episodes.json" "$SLUG" "$WORK/$SLUG.mp3"
python "$STUDIO/blog.py" publish "$REPO/audio/episodes.json" "$SLUG" "$WORK/$SLUG.mp3"
python "$STUDIO/blog.py" check "$REPO/audio/episodes.json" "$SLUG"
cd "$REPO"
python hack/build-pages.py
```

发布工具通过隐藏输入或标准输入接收本站服务凭据。不要将凭据或专属订阅地址放入参数、日志或仓库。发布超时先用 `check` 回读。确认 `ready`、`inFeed` 和 `readAloud` 均为真后再发布文字。网页仅按已启用公开朗读的节目编号、章号、段号请求合成，无法指定任意文本。
