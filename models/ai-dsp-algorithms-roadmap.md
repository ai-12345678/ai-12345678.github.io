# 人工智能、DSP 与算法学习笔记

以语音与端侧 AI 为贯穿案例，按「基础概念 → 小实验 → 工程应用」逐个记录。DSP 在这里指数字信号处理；DSP 处理器是另一层硬件实现。

## 学习顺序与记录状态

| 顺序 | 主题 | 本次记录 |
| --- | --- | --- |
| 01 | 采样、量化、混叠与 PCM | [DSP 入门笔记](dsp-01-sampling.html) · [奈奎斯特频率说明](../speech/nyquist-frequency.html) |
| 02 | 算法复杂度与滑动窗口 | [算法入门笔记](algorithms-01-complexity.html) |
| 03 | 人工智能、机器学习与模型评估 | [AI 入门笔记](ai-01-learning-basics.html) |
| 04 | 向量、矩阵、概率与梯度 | 待写 |
| 05 | 卷积、冲激响应与 FIR 滤波 | 待写 |
| 06 | DFT、FFT、频谱与窗函数 | 待写 |
| 07 | STFT、Mel 频谱与音频特征 | [完整 Fbank 逐步计算教程](../speech/fbank-feature-extraction-complete.html) · [Fbank 原理](../speech/fbank-principles.html) |
| 08 | 线性回归、损失函数与梯度下降 | 待写 |
| 09 | 神经网络、反向传播与优化 | [从“京”的分数反传到第一层](qwen3-math.html) · [听第 13 期](../audio/index.html#qwen3math) |
| 10 | CNN、注意力与 Transformer | [Qwen3-1.7B 的注意力与门控](qwen3-math.html) · CNN 待写 |
| 11 | VAD、关键词检测与语音识别 | [关键词检测](zipformer-kws-guide.html) · [ALSA 批量收音与识别评测](../speech/alsa-batch-asr.html) · [收听第 07 期](../audio/index.html#alsabatch) |
| 12 | ONNX、量化与端侧部署 | 待写 |
| 13 | 分类任务、Sigmoid / Softmax 与损失函数 | [分类任务的激活函数与损失函数](classification-activation-functions.html) |
| 14 | 音频重采样、插值、低通/高通与多声道混合 | [图解与手算 Demo](audio-resampling-filtering-mixing.html) |
| 15 | 语音合成、声音复刻与推理加速 | [CosyVoice 加速原理](cosyvoice-inference-speed.html) · [语音博客文字稿与朗读](../audio/index.html#cosyvoice) · [KV 缓存插件补篇](cosyvoice-inference-speed.html#cosykv) · [收听第 04 期](../audio/index.html#cosykv) |
| 16 | 嵌入式语音设备上电与任务调度 | [ESP32-S3 与 FreeRTOS 启动流程](../speech/freertos-esp32s3-boot.html) · [语音博客文字稿与朗读](../audio/index.html#freertos) · [ESP-IDF 最小知识集](../speech/esp-idf-minimum.html) · [收听第 08 期](../audio/index.html#espidf) · [55 个术语速查](../speech/esp-idf-words.html) · [听读第 09 期](../audio/index.html#idfwords) · [FreeRTOS 最小知识集](../speech/freertos-words.html) · [听读第 10 期](../audio/index.html#rtoswords) · [背光、使能与 SPI 共享](../speech/display-bus.html) · [听读第 11 期](../audio/index.html#displaybus) |
| 17 | 视频生成、声画对齐与成片成本 | [阿里、快手、字节视频模型盘点](video-models-20261226.html) · [语音博客文字稿与朗读](../audio/index.html#video20261226) |
| 18 | Qwen3-TTS 声音克隆与 KV 前缀复用 | [缓存标识实验与插件评估](qwen3-tts-kv-cache.html) · [收听第 05 期](../audio/index.html#qwen3kv) |
| 19 | vLLM 插件、解码扩展与并行部署 | [插件加载与请求隔离实验](vllm-extension-points.html) · [收听第 06 期](../audio/index.html#vllmext) |
| 20 | ESP32 音频播放与无声排查 | [13 个名词与排查表](../speech/esp32-audio-playback.html) · [收听第 12 期](../audio/index.html#esp32audio) · [互动练习台](../audio/esp32-practice.html) |
| 21 | 通用 AI 学习教练 | [教材与实践版](../agents/ai-learning-coach.html) · [用 ESP32 练习独立判断](../speech/esp32-audio-playback.html#quiz) |
| 22 | ESP32-S3 串口调试与固件烧录 | [Sandbox 串口代理原理与上板步骤](../linux/sandbox-serial-bridge.html) · [Mac 环境准备](../linux/mac-sandbox.html) |
| 23 | 声源定位与麦克风阵列 | [从到达时间差到方向角](esp32-sound-localization.html) · [双麦演示](esp32-sound-localization.html#lab) · [ESP32-S3 上板实验](esp32-sound-localization.html#board) |
| 24 | ESP32-S3 硬件架构与原理图 | [从彩灯到功放](../speech/esp32-s3-hardware.html) · [10 页读图练习册与答案](../assets/esp32-s3-hardware/schematic-workbook.pdf) |
| 25 | ESP32-S3 引脚、通信与录音采样 | [27 个术语与芯片、模组、开发板实物对照](../speech/esp32-signals.html) · [听读第 14 期](../audio/index.html#esp32signals) |
| 26 | 负载均衡与一致性哈希 | [150 个等权后端的分布实测](../network/nginx-consistent-hash.html) · [热增删节点与 UID 迁移](../network/nginx-consistent-hash.html#change) |
| 27 | 本地服务与回环地址 | [IPv4、IPv6 与同端口示例](../network/loopback.html) · [听读第 15 期](../audio/index.html#loopback) |
| 28 | 大模型推理网关的 QPS 与并发限流 | [从一个限流引发的思考](llm-inference-rate-limiting.html) · [压测数据与 Redis Lua 脚本附录](llm-inference-rate-limiting-appendix.html) |

前三篇是概念入口，后续从数学与信号处理基础展开。每次完成一篇后更新此表；「待写」表示尚未完成，没有预先创建空文章。

## 每篇笔记怎么写

1. 要解决的问题与先修知识。
2. 直观解释、符号含义和适用条件。
3. 一个可以运行的小实验。
4. 常见误区与工程取舍。
5. 自测题、参考资料和下一步。

运行示例得到的结果与预期结果分别记录；尚未实测的模型性能不写成结论。

## 已有资料如何衔接

- [Linux 环境安装](../linux/linux-env-install.html) 提供 amd64 和 arm64 的 Python 3 安装方法，适合准备模型实验环境。
- [Python、PyTorch 与 CUDA 运行环境排障](../linux/python-pytorch-cuda-runtime-troubleshooting.html)：已整理；模型部署遇到 GLIBC、CXXABI、编译器或子进程环境问题时查阅。
- [Zipformer 唤醒词方案](zipformer-kws-guide.html)：完成音频特征与关键词检测基础后阅读。
- [I2S 时钟与数据原始笔记](https://github.com/ai-12345678/ai-12345678.github.io/blob/main/Embodied-AI/i2s_clock_data_summary.md)：用于理解采样后的 PCM 如何通过硬件接口传输。
- [网页调用自己的 Chrome 扩展](../agents/webpage-chrome-extension.html) 已整理，可用于实现网页与浏览器扩展的消息通信。

## 参考资料

- [MIT 6.003 Signals and Systems](https://ocw.mit.edu/courses/6-003-signals-and-systems-fall-2011/)
- [MIT 6.006 Introduction to Algorithms](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-fall-2011/)
- [动手学深度学习](https://zh.d2l.ai/)

下一篇计划：向量、矩阵、概率与梯度。后续笔记需要在继续学习时逐篇补充。
