# ESP32 音频播放　从听懂名词到排查无声

[收听第 12 期](../audio/index.html#esp32audio) · [打开互动练习台](../audio/esp32-practice.html) · <a href="../audio/esp32-practice.html" download="AI学习与判断练习台-教材与实践版.html">保存离线练习台</a> · [学习方法](../agents/ai-learning-coach.html)

**快速定位**　[13 个名词](#terms) · [4 次实作](#labs) · [6 道判断题](#quiz) · [无声排查表](#sheet) · [对照解析](#answers) · [参考资料](#refs)

> “I²C 已经扫到地址了，功放也使能了，喇叭怎么还是没声？”

这两条信息还没有回答一个关键问题。**播放中的那一段声音，最后在哪个位置仍然能确认是对的？** 同一句“没声”，数字样本全零和功放输入已有预期波形，下一步要查的地方完全不同。

本节的交付物是一张能交给同事继续处理的排查表。全程可先用纸笔完成。以 ESP32-S3-Korvo-2 V3.1.2 和 ESP-IDF v5.5.1 为例，具体板卡仍须核对自己的版本。网名来自图纸，工作对白、计时、数值和异常情况为教学示例。没有做硬件实测。

## 先读哪些材料

1. **声音怎样变成数字**　田惠英、林雪芬、唐伟《多媒体技术与应用教程》第 3 版，按第 3 章 §3.2.1～3.2.4 和 §3.4.2 的目录安排，依次学采样、量化、编码和数据量。出版社目录用来定顺序，概念另据大学讲义和技术文档解释。见资料 01～03、15、16。
2. **样本怎样送到芯片**　教材这一版前言说明删去了音频接口相关内容。接口部分另读 NXP 总线规范，再对照 ESP-IDF 配置和这块板的原理图。见资料 04～10。
3. **芯片怎样受控并驱动喇叭**　用大学嵌入式课程第 13 章理解数模转换，再看板图中的音频芯片 U11、功放 U13 与控制脚。资料 13 的板卡指南用于理解功能，具体网名以资料 10 的 V3.1.2 原理图为准。

**怎么读**　第一次接触可按 01～13 顺读。只想跟上项目讨论，先按下表找同事说的词，读完那一节就做对应的 E 练习。各卡的「名词从哪来」解释构词与有据可查的规范记录。未注明历史的词，没有对其首创者作出判断。

## 三条路径先分清

| 要核实的事 | 从哪里追到哪里 | 证据到哪里为止 |
|---|---|---|
| 配置有没有送达 | 主控经 I²C 访问音频芯片 | 地址应答仅说明该次寻址收到响应。可读配置需另行核对 |
| 要播的内容到了哪里 | 内存样本 → 主控发送端 → I²S → ES8311 播放输入 → 数模转换 → 功放 → 扬声器 | 确认到哪一级，就记录到哪一级。要区分有节拍、数值正确和真实出声 |
| 功放是否满足工作条件 | 板级控制配置 → PA_CTRL → U13 CTRL | 对照该芯片的有效条件。即使条件满足，还需要供电和输入信号 |

## 中英文与工作叫法速查 <a id="terms"></a>

| 序号 | 中文名 | 英文与标记 | 现场叫法 | 源码或原理图 | 练习 |
| --- | --- | --- | --- | --- | --- |
| 01 | [采样率](#word-01) | Sampling Rate · fₛ | 采样频率、采样率，口头说“十六 K”时要确认指的是采样率 | sample_rate_hz | [E1](#e1) |
| 02 | [量化位数](#word-02) | Bit Depth · bit / sample | 位深、量化位数，工程里也会听到“有效位宽” | data_bit_width，另查 slot_bit_width | [E1](#e1) |
| 03 | [脉冲编码调制](#word-03) | Pulse Code Modulation · PCM | PCM 数据、裸 PCM、原始采样数据 | PCM，常见文件扩展名 .pcm，实际格式仍需核对 | [E1](#e1) |
| 04 | [芯片间数字音频串行总线](#word-04) | Inter-IC Sound · I²S / I2S | I2S 总线、音频口、音频数据通道 | i2s_channel_write，bclk、ws、dout | [E2](#e2) |
| 05 | [时隙宽度](#word-05) | Slot Bit Width · slot_bit_width | 槽宽、时隙位宽、一个声道占几位 | slot_bit_width、data_bit_width | [E2](#e2) |
| 06 | [位时钟](#word-06) | Bit Clock · BCLK / SCK | 位钟、位时钟。规范写 SCK，本板图写 SCLK | bclk ↔ Codec_I2S0_SCLK | [E2](#e2) |
| 07 | [字选择信号](#word-07) | Word Select · WS / LRCK / LRCLK | 左右声道时钟、左右时钟、帧同步信号 | ws ↔ Codec_I2S0_LRCK | [E2](#e2) |
| 08 | [串行数据](#word-08) | Serial Data · SD / DOUT / DIN | 数据线、发送数据、接收数据 | ESP32 dout → Codec_I2S0_DSDIN → ES8311 的 DSDIN | [E3](#e3) |
| 09 | [集成电路间总线](#word-09) | Inter-Integrated Circuit · I²C / I2C | I 方 C、I 二 C，图上找 SDA 和 SCL | i2c_master_probe，ES_I2C_SDA、ES_I2C_CLK | [E3](#e3) |
| 10 | [音频编解码器](#word-10) | Audio Codec · Codec | 音频芯片、Codec 芯片。这里特指板上的硬件 | audio_codec、U11 ES8311 | [E3](#e3) |
| 11 | [数模转换器](#word-11) | Digital-to-Analog Converter · DAC | 数模、DAC、播放转换通道 | ES8311 的 DAC 通道，查看 U11 输出侧 | [E4](#e4) |
| 12 | [功率放大器](#word-12) | Power Amplifier · PA | 功放、喇叭功放、功放芯片 | U13 NS4150，IN+、IN− 与 OUT+、OUT− | [E4](#e4) |
| 13 | [使能](#word-13) | Enable · EN，具体信号名依项目 | 使能、打开、拉到有效电平。口头说“拉高”要先确认极性 | PA_CTRL → U13 CTRL，板卡配置示例 gpio_pa_control、pa_active_level | [E4](#e4) |

## 声音怎样变成数字

### 01　采样率 · fₛ <a id="word-01"></a>

**1　是什么**　每个声道在单位时间内取得的样本数。16 kHz 表示每声道每秒 16,000 个取样点。一个点记录某一刻的幅度。

**2　叫什么**　采样率 · Sampling Rate · fₛ。读法　SAM-pling rate，重音在 SAM，符号读 f sub s。

工作叫法　采样频率、采样率，口头说“十六 K”时要确认指的是采样率。

现场示例　“这段音频是十六 K 还是四十八 K？”

查找位置　sample_rate_hz

**3　名词从哪来**　sample 是样本，sampling 是取样，rate 是速率。下标 s 提醒这里讨论 sampling。Hz 表示每秒的周期数。

**4　干什么用**　采集时决定多久取一次，播放时决定按多快的节奏读这些点。输入是样本和速率，输出有确定的时间长度。

**5　能解决什么问题**　把样本个数换算成时间。它没有说明每个点要占几位，也没有说明总线每秒传几位。

**6　工作中具体解决哪件事**　一段提示音听起来变快。若 16,000 个单声道样本原应播放 1 秒，却在无重采样时按 32 kHz 读出，只需 0.5 秒。先核对源文件与播放配置。

**自己试一次 · E1**　固定 24,000 个单声道样本，比较按 16 kHz 和 24 kHz 读取所需的时间。

**做到哪一步可以停**　应得到 1.5 秒与 1 秒，能写出样本数 ÷ 每秒样本数，并指出有重采样时要重新计数。

资料　[01](https://www.tup.tsinghua.edu.cn/booksCenter/bookcatalog?id=08798701)　·　[02](https://users.ece.utexas.edu/~valvano/EE445L/ebook/Chapter2_DigitalSampling.htm)　·　[03](https://learn.microsoft.com/zh-cn/azure/ai-services/speech-service/concepts/audio-concepts)　·　[06](https://docs.espressif.com/projects/esp-idf/zh_CN/v5.5.1/esp32s3/api-reference/peripherals/i2s.html)

### 02　量化位数 · bit / sample <a id="word-02"></a>

**1　是什么**　量化把连续的幅度划到有限个等级。这里的位深指线性 PCM 表示一个样本所用的有效二进制位数。

**2　叫什么**　量化位数 · Bit Depth · bit / sample。读法　bit depth 可读 /bɪt depθ/，16-bit 读 sixteen bit。

工作叫法　位深、量化位数，工程里也会听到“有效位宽”。

现场示例　“文件是 16 位，为什么线上占 32 位？”

查找位置　data_bit_width，另查 slot_bit_width

**3　名词从哪来**　bit 是二进制位，depth 是深度。用多少位表示一个点，就有多少种可能的编码组合。16 位最多有 2 的 16 次方种编码。

**4　干什么用**　取一次幅度，找到相应等级，用固定数量的位表示。播放端按约定解释这些位。

**5　能解决什么问题**　决定一个样本能区分多少种数值。存储容器和线路时隙可以预留更多位置。增加空位不会自动增加原始精度。

**6　工作中具体解决哪件事**　一份 16 位素材放进 32 位时隙，频率核算却相差一倍。先把有效数据位宽和传输时隙宽度写成两个字段。

**自己试一次 · E1**　保持每个样本为 16 位，分别画出 16 位和 32 位时隙。先不假定有效位靠左还是靠右。

**做到哪一步可以停**　指出两份图各有 16 位有效数据。第二份多出 16 个位置。对齐方式需另查格式。

资料　[01](https://www.tup.tsinghua.edu.cn/booksCenter/bookcatalog?id=08798701)　·　[02](https://users.ece.utexas.edu/~valvano/EE445L/ebook/Chapter2_DigitalSampling.htm)　·　[03](https://learn.microsoft.com/zh-cn/azure/ai-services/speech-service/concepts/audio-concepts)　·　[06](https://docs.espressif.com/projects/esp-idf/zh_CN/v5.5.1/esp32s3/api-reference/peripherals/i2s.html)

### 03　脉冲编码调制 · PCM <a id="word-03"></a>

**1　是什么**　先按时间取样，再把幅度量化、编码的一种数字表示方式。本例使用有符号、16 位、线性 PCM。可以把内容看作按时间排列的一串数字。

**2　叫什么**　脉冲编码调制 · Pulse Code Modulation · PCM。读法　P-C-M，逐字母读。

工作叫法　PCM 数据、裸 PCM、原始采样数据。

现场示例　“把送进播放接口前的 PCM 留一段。”

查找位置　PCM，常见文件扩展名 .pcm，实际格式仍需核对

**3　名词从哪来**　pulse 是脉冲，code 是编码，modulation 是调制。名称来自用编码的脉冲序列表示采样值。

**4　干什么用**　播放程序按采样率、位深、声道和字节顺序读出样本，再交给音频接口。

**5　能解决什么问题**　让两个程序按一致规则保存和交换音频。只说“PCM”还缺参数，WAV 是容器，不能仅凭扩展名推定编码。

**6　工作中具体解决哪件事**　1 秒、16 kHz、单声道、16 位紧凑存放的裸 PCM 应有 32,000 字节。大小相符仍可能全是静音，要再看样本值。

**自己试一次 · E1**　比较两个各 32,000 字节的模拟缓冲区。甲每个样本均为 0，乙有规律地交替出现 1000 和 −1000。

**做到哪一步可以停**　两段名义时长均为 1 秒。只有乙包含变化的数值，仍需验证它有没有送到接收端。

资料　[01](https://www.tup.tsinghua.edu.cn/booksCenter/bookcatalog?id=08798701)　·　[03](https://learn.microsoft.com/zh-cn/azure/ai-services/speech-service/concepts/audio-concepts)　·　[15](https://www.analog.com/en/resources/glossary/pcm.html)

## 样本怎样送到芯片

### 04　芯片间数字音频串行总线 · I²S / I2S <a id="word-04"></a>

**1　是什么**　在芯片之间同步传送数字音频的串行接口。标准模式通过时钟、字选择和串行数据让两端协调。

**2　叫什么**　芯片间数字音频串行总线 · Inter-IC Sound · I²S / I2S。读法　eye-squared-ess，工程中也写 IIS。

工作叫法　I2S 总线、音频口、音频数据通道。

现场示例　“控制口通了，I2S 有在送数吗？”

查找位置　i2s_channel_write，bclk、ws、dout

**3　名词从哪来**　inter 是相互之间，IC 是 integrated circuit，即集成电路，sound 是声音。名称直接说明“芯片间传声音”。NXP 修订记录可追溯至 1986 年的 Philips 规范。

**4　干什么用**　主控按约定的时钟与左右位置把样本交给音频芯片。标准三种信号以外，器件还可能需要单独的主时钟 MCLK。

**5　能解决什么问题**　解决两颗芯片怎样按相同节拍、顺序和边界交换样本。它不负责替功放开启输出，也不保证声音可听。

**6　工作中具体解决哪件事**　智能玩具无声。设备地址有应答时，下一项是对照实际板图和协议配置，检查播放期的时钟、字选择和数据。

**自己试一次 · E2**　在 J15 图中圈出位时钟、字选择、送入芯片的数据三根线，把额外的主时钟单独标出。

**做到哪一步可以停**　分别找到 SCLK、LRCK、DSDIN 和 MCLK，且能说明本板播放路径上的方向。

资料　[04](https://www.nxp.com/docs/en/user-manual/UM11732.pdf#page=3)　·　[05](https://docs.espressif.com/projects/arduino-esp32/en/latest/libraries/i2s.html)　·　[06](https://docs.espressif.com/projects/esp-idf/zh_CN/v5.5.1/esp32s3/api-reference/peripherals/i2s.html)　·　[10](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=4)

### 05　时隙宽度 · slot_bit_width <a id="word-05"></a>

**1　是什么**　一个时隙是每帧中预留给一组数据的位置。时隙宽度表示这个位置占用多少个位时钟周期。这里用一帧两个时隙的标准模式。

**2　叫什么**　时隙宽度 · Slot Bit Width · slot_bit_width。读法　slot bit width，美音可读 /slɑːt bɪt wɪdθ/。

工作叫法　槽宽、时隙位宽、一个声道占几位。

现场示例　“先看槽宽，别只看有效位数。”

查找位置　slot_bit_width、data_bit_width

**3　名词从哪来**　slot 是预留的位置，bit 是位，width 是宽度。连起来就是每个位置占几个位。这里使用驱动字段名，没有另造缩写。

**4　干什么用**　发送和接收两端按同样的宽度区分相邻数据。两个 32 位时隙意味着一帧占 64 个位时钟周期。

**5　能解决什么问题**　使双方知道下一组数据从哪里开始。有效数据只有 16 位时，仍可能占 32 位时隙。

**6　工作中具体解决哪件事**　配置说明只写了“16 位”，工程师无法判断 512 kHz 是否正常。再查每帧有几个时隙以及每个时隙的宽度。

**自己试一次 · E2**　一帧固定两个时隙，先画两个 16 位格，再改为两个 32 位格。

**做到哪一步可以停**　写出每帧分别需要 32、64 个时钟周期。不能只从音频文件是单声道推断线上只有一个时隙。

资料　[06](https://docs.espressif.com/projects/esp-idf/zh_CN/v5.5.1/esp32s3/api-reference/peripherals/i2s.html)　·　[04](https://www.nxp.com/docs/en/user-manual/UM11732.pdf#page=3)

### 06　位时钟 · BCLK / SCK <a id="word-06"></a>

**1　是什么**　给串行数据每一位提供同步节拍的时钟信号。接收端据此逐位读数据。

**2　叫什么**　位时钟 · Bit Clock · BCLK / SCK。读法　B-C-L-K，也可读 bit clock。

工作叫法　位钟、位时钟。规范写 SCK，本板图写 SCLK。

现场示例　“位钟有吗？怎么量到一兆多？”

查找位置　bclk ↔ Codec_I2S0_SCLK

**3　名词从哪来**　bit 是一位二进制数据，clock 是时钟。BCLK 来自 Bit Clock。I²S 规范称这条线为 serial clock，写作 SCK。

**4　干什么用**　控制端产生时钟，发送端依节拍送数据，接收端按指定边沿取位。标准双时隙下，频率等于采样率乘 2 再乘时隙宽度。

**5　能解决什么问题**　即使数据连续为零，接收端也能数清传过几位。测到位钟只能证明有节拍，还要看字边界与内容。

**6　工作中具体解决哪件事**　16 kHz、两时隙、每个 32 位，预期 16,000 × 2 × 32 = 1,024,000 Hz。即使样本仅 16 位，1.024 MHz 也符合该配置。

**自己试一次 · E2**　只把每个时隙改为 16 位，预测 BCLK 和帧频。随后在 J15 中找到对应信号。

**做到哪一步可以停**　BCLK 降到 512 kHz，帧频仍是 16 kHz。J15 第 2 脚在此板图标为 Codec_I2S0_SCLK。不能仅凭 SCLK 字样认定属于 I²S。

资料　[04](https://www.nxp.com/docs/en/user-manual/UM11732.pdf#page=3)　·　[05](https://docs.espressif.com/projects/arduino-esp32/en/latest/libraries/i2s.html)　·　[06](https://docs.espressif.com/projects/esp-idf/zh_CN/v5.5.1/esp32s3/api-reference/peripherals/i2s.html)　·　[10](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=4)

### 07　字选择信号 · WS / LRCK / LRCLK <a id="word-07"></a>

**1　是什么**　在标准双时隙 I²S 中，标识当前声道位置的同步信号。一个完整周期对应一个左右声道帧。

**2　叫什么**　字选择信号 · Word Select · WS / LRCK / LRCLK。读法　W-S，或 L-R-C-K。

工作叫法　左右声道时钟、左右时钟、帧同步信号。

现场示例　“左右时钟对不对？现在到底播哪个声道？”

查找位置　ws ↔ Codec_I2S0_LRCK

**3　名词从哪来**　word 是由多位组成的数据字，select 是选择。LR 来自 left 和 right，CK 或 CLK 表示 clock。

**4　干什么用**　让接收端区分每帧中两个数据位置。具体极性和相对位移必须按两端的格式核对。

**5　能解决什么问题**　位时钟只能告诉接收端何时读一位。字选择还告诉它这一组数据属于哪个位置。

**6　工作中具体解决哪件事**　左右时钟为 16 kHz，每秒记录到约 32,000 个翻转沿。若把上升和下降都数了一遍，不能据此说采样率翻倍。

**自己试一次 · E2**　模拟 1 毫秒内有 16 个完整周期。分别数周期和上下沿总数。

**做到哪一步可以停**　应报帧频 16 kHz，两个方向的边沿合计约 32 个。不能把边沿数直接当周期数。

资料　[04](https://www.nxp.com/docs/en/user-manual/UM11732.pdf#page=3)　·　[05](https://docs.espressif.com/projects/arduino-esp32/en/latest/libraries/i2s.html)　·　[06](https://docs.espressif.com/projects/esp-idf/zh_CN/v5.5.1/esp32s3/api-reference/peripherals/i2s.html)　·　[10](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=4)

### 08　串行数据 · SD / DOUT / DIN <a id="word-08"></a>

**1　是什么**　按先后顺序逐位承载样本内容的信号。输入和输出取决于站在哪颗芯片看。

**2　叫什么**　串行数据 · Serial Data · SD / DOUT / DIN。读法　S-D，D-out，D-in。

工作叫法　数据线、发送数据、接收数据。

现场示例　“有时钟了，数据线上送的是什么？”

查找位置　ESP32 dout → Codec_I2S0_DSDIN → ES8311 的 DSDIN

**3　名词从哪来**　serial 表示按顺序串行，data 是数据。out 指从这一端出去，in 指进入这一端。DSDIN 在本例为芯片的播放数据输入。

**4　干什么用**　播放时主控把数字样本送出，音频芯片从自己的数据输入端接收并交给播放通道。

**5　能解决什么问题**　把内容和节拍分开传送。仅见跳变无法证明数据正确，必须按约定的格式解出样本再比。

**6　工作中具体解决哪件事**　测试人员抓到录音方向的数据就说播放正常。先按图追踪主控的 DOUT 和芯片的 DSDIN，再拿已知非零样本比对。

**自己试一次 · E3**　模拟源序列为 0、1000、0、−1000。甲在正确时隙解得全零，乙解得与源一致。比较下一步。

**做到哪一步可以停**　甲先确认解码设置、发送缓冲与时隙映射。乙可以继续检查转换和输出端。两者都不足以单独证明有声。

资料　[04](https://www.nxp.com/docs/en/user-manual/UM11732.pdf#page=3)　·　[05](https://docs.espressif.com/projects/arduino-esp32/en/latest/libraries/i2s.html)　·　[06](https://docs.espressif.com/projects/esp-idf/zh_CN/v5.5.1/esp32s3/api-reference/peripherals/i2s.html)　·　[10](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=4)

## 芯片怎样受控并驱动喇叭

### 09　集成电路间总线 · I²C / I2C <a id="word-09"></a>

**1　是什么**　一种带寻址和应答机制的双线串行总线。SDA 传数据，SCL 给时钟。本例中它用于配置音频芯片。

**2　叫什么**　集成电路间总线 · Inter-Integrated Circuit · I²C / I2C。读法　eye-squared-see 或 eye-two-see。

工作叫法　I 方 C、I 二 C，图上找 SDA 和 SCL。

现场示例　“地址扫到了，寄存器配对了吗？”

查找位置　i2c_master_probe，ES_I2C_SDA、ES_I2C_CLK

**3　名词从哪来**　inter 表示之间，integrated circuit 是集成电路，合起来指集成电路之间的通信。Philips 开发，NXP 规范修订表列出 1982 年首版。

**4　干什么用**　主控寻址设备，读写配置。探测函数查看地址阶段是否有应答，英文 Acknowledge，简称 ACK。

**5　能解决什么问题**　多颗器件能共用通信线并用地址区分。地址应答只回答了一个小问题，具体设备身份、配置内容和音频流还需分开确认。

**6　工作中具体解决哪件事**　探测到地址但喇叭没声。对照板图确认器件，再查初始化结果、静音、输出路由以及 I²S 播放样本。

**自己试一次 · E3**　甲只有地址应答。乙多一条可读配置寄存器的回读值，且与期望一致。列出两者证据差别。

**做到哪一步可以停**　乙多验证了一个可回读的配置值。两份记录都无法证明扬声器实际发声。

资料　[07](https://www.nxp.com/docs/en/user-guide/UM10204.pdf#page=1)　·　[08](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/peripherals/i2c.html)　·　[09](https://docs.espressif.com/projects/esp-board-manager/zh_CN/latest/references/devices/audio-codec.html)　·　[10](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=4)　·　[14](https://cdn.sparkfun.com/datasheets/IoT/Simblee%20User%20Guide%20v2.05.pdf#page=14)

### 10　音频编解码器 · Codec <a id="word-10"></a>

**1　是什么**　本例中同时具有模拟转数字和数字转模拟能力的音频芯片。软件文档中的 codec 也可能指处理媒体格式的算法。

**2　叫什么**　音频编解码器 · Audio Codec · Codec。读法　英语可读 KOH-dek。

工作叫法　音频芯片、Codec 芯片。这里特指板上的硬件。

现场示例　“Codec 初始化过了，播放通路打开了吗？”

查找位置　audio_codec、U11 ES8311

**3　名词从哪来**　audio 表示音频，codec 由 coder 和 decoder 缩合，分别表示编码器和解码器。硬件语境要结合器件型号理解。

**4　干什么用**　一边接受控制配置，一边接收播放样本。数字转模拟部分输出模拟音频，再送到后级。

**5　能解决什么问题**　把接口与信号转换集成在一颗器件上。初始化返回成功仍要分别验证音频数据、转换路径与后级输出。

**6　工作中具体解决哪件事**　播放无声时有人建议换解码库。先查文件是否已能产生预期 PCM，再确定问题位于软件解码、芯片配置还是模拟输出。

**自己试一次 · E3**　把“文件能解出正确数值”“芯片地址有应答”“芯片输出有目标波形”写到三个不同的位置。

**做到哪一步可以停**　依次对应软件样本、控制和转换输出。能说明每个位置还不能排除的故障。

资料　[09](https://docs.espressif.com/projects/esp-board-manager/zh_CN/latest/references/devices/audio-codec.html)　·　[10](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=4)　·　[12](https://www.analog.com/en/resources/technical-articles/using-the-maxq3120-in-codec-applications.html)　·　[13](https://docs.espressif.com/projects/esp-adf/zh_CN/latest/multimedia-boards/dev-boards/user-guide-esp32-s3-korvo-2-v3.0.html)

### 11　数模转换器 · DAC <a id="word-11"></a>

**1　是什么**　把数字量转换成相应模拟量的电路。音频场景下，一串按时间到来的数值被转换成连续时间的电信号。

**2　叫什么**　数模转换器 · Digital-to-Analog Converter · DAC。读法　D-A-C，或读作 /dæk/。

工作叫法　数模、DAC、播放转换通道。

现场示例　“数字样本是对的，DAC 后面有波形吗？”

查找位置　ES8311 的 DAC 通道，查看 U11 输出侧

**3　名词从哪来**　digital 是数字的，to 表示转换方向，analog 是模拟的，converter 是转换器。反方向是模拟转数字，简称 ADC。

**4　干什么用**　音频芯片接收数字样本，通过转换和输出级把音频交给功放。

**5　能解决什么问题**　让处理数字的系统能连接模拟音频电路。正确的模拟信号还需要合适的功率驱动扬声器。

**6　工作中具体解决哪件事**　芯片输入有可核对的样本，输出却没有预期波形。先核对时钟、格式、静音、音量与播放路由，证据还不足以判芯片损坏。

**自己试一次 · E4**　对照两份模拟记录。数字输入相同，A 的转换输出无目标波形，B 的转换输出与参考一致。

**做到哪一步可以停**　A 继续查转换及配置，B 转查功放、连接和扬声器。只写优先检查路径，不直接判定元件损坏。

资料　[11](https://users.ece.utexas.edu/~valvano/Volume1/E-Book/C13_DACSound.htm)　·　[12](https://www.analog.com/en/resources/technical-articles/using-the-maxq3120-in-codec-applications.html)　·　[13](https://docs.espressif.com/projects/esp-adf/zh_CN/latest/multimedia-boards/dev-boards/user-guide-esp32-s3-korvo-2-v3.0.html)　·　[10](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=4)

### 12　功率放大器 · PA <a id="word-12"></a>

**1　是什么**　从电源取得能量，用输入信号控制输出，使其有足够功率驱动负载的电路。本例的负载是扬声器。

**2　叫什么**　功率放大器 · Power Amplifier · PA。读法　P-A，逐字母读。

工作叫法　功放、喇叭功放、功放芯片。

现场示例　“功放前有信号，功放后呢？”

查找位置　U13 NS4150，IN+、IN− 与 OUT+、OUT−

**3　名词从哪来**　power 是功率，amplifier 是放大器。名称强调向负载交付功率的能力。

**4　干什么用**　输入接收前级模拟信号，输出级驱动扬声器。工作还依赖供电、控制状态和连接。

**5　能解决什么问题**　小信号级通常难以直接驱动扬声器。即使功放处于允许工作状态，也无法把一段全零数字样本恢复成原本的提示音。

**6　工作中具体解决哪件事**　耳机路径有声但外放无声。先对照两条路径的分叉，核对外放功放输入、供电、控制和负载。耳机正常只能验证共有的一部分。

**自己试一次 · E4**　在图纸中从扬声器沿网名向前追溯，标出功放的音频输入、输出、供电和控制四类连接。

**做到哪一步可以停**　能在 U13 分清 IN、OUT、VCC 和 CTRL，说明控制脚不传送节目内容。

资料　[10](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=4)　·　[11](https://users.ece.utexas.edu/~valvano/Volume1/E-Book/C13_DACSound.htm)　·　[13](https://docs.espressif.com/projects/esp-adf/zh_CN/latest/multimedia-boards/dev-boards/user-guide-esp32-s3-korvo-2-v3.0.html)

### 13　使能 · EN，具体信号名依项目 <a id="word-13"></a>

**1　是什么**　让某个功能进入允许工作状态的控制动作或条件。这里指允许功放工作，实际是否输出仍取决于输入和其他条件。

**2　叫什么**　使能 · Enable · EN，具体信号名依项目。读法　enable 读 /ɪˈneɪbəl/，EN 可逐字母读。

工作叫法　使能、打开、拉到有效电平。口头说“拉高”要先确认极性。

现场示例　“功放已经使能了，为什么喇叭还是没声？”

查找位置　PA_CTRL → U13 CTRL，板卡配置示例 gpio_pa_control、pa_active_level

**3　名词从哪来**　英语 enable 意为使其能够，EN 是常见缩写。PA_CTRL 中 PA 指功放，CTRL 来自 control，表示控制。不同芯片的 CTRL 可能还有模式选择功能。

**4　干什么用**　软件依据板级定义控制引脚，芯片按手册解释电平或时序。音频内容另由信号输入提供。

**5　能解决什么问题**　可以单独管理模块的工作状态。有效电平可能为高也可能为低，软件写入成功也不能独立证明芯片引脚已经达到要求。

**6　工作中具体解决哪件事**　软件写了 1，喇叭没声。先核对板型、映射、芯片有效条件和实际状态，再查输入有没有目标信号。这个 1 本身不足以证明功放已工作。

**自己试一次 · E4**　模拟两块板都记录控制线为高。甲约定高有效，乙约定低有效，均为简单电平控制。判断哪块满足该项条件。

**做到哪一步可以停**　只有甲满足本题给定的允许条件。不能将假设套到实板，实际逻辑要查具体型号和板级连接。

资料　[09](https://docs.espressif.com/projects/esp-board-manager/zh_CN/latest/references/devices/audio-codec.html)　·　[10](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=4)

## 最小经验集　把 13 个词合成 4 次判断 <a id="labs"></a>

同一张图、同一份数据可在多张卡中复用。先选和工作有关的一行。各卡的小练习可用来替换对应环节，不必把所有小练习额外叠加。给每次实作保留「预测、唯一变化、结果、例外、下一步」。下表按分钟试排，含下一次的独立复测，不含硬件准备和等待真实反馈。

| 任务 | 入口 | 补缺 | 实作 | 反例 | 复测 | 合计，可跳过补缺 |
| --- | --- | --- | --- | --- | --- | --- |
| E1　音频缓冲区里的时长和内容符合预期吗？ | 2 | 5 | 8 | 3 | 3 | 16～21 |
| E2　图纸里的时钟与驱动配置对得上吗？ | 3 | 5 | 10 | 3 | 4 | 20～25 |
| E3　控制口有应答时，播放样本真的到芯片了吗？ | 3 | 5 | 10 | 4 | 3 | 20～25 |
| E4　功放控制满足要求，仍无声，下一步查哪里？ | 3 | 6 | 12 | 4 | 5 | 24～30 |

### E1　音频缓冲区里的时长和内容符合预期吗？ <a id="e1"></a>

用 8 分钟核算 16 kHz、单声道、16 位紧凑裸 PCM。甲和乙各 64,000 字节，甲全零，乙是非零测试序列。按 32 kHz 重算时长。

**特别容易误判**　把容器头、填充位算成样本，或者只看字节数。

**交付标准**　每段原为 2 秒，改用 32 kHz 且不重采样则为 1 秒。两者长度相同，内容不同。交一张参数与内容对照表。

### E2　图纸里的时钟与驱动配置对得上吗？ <a id="e2"></a>

用 10 分钟标记 J15，按 16 kHz、两个 32 位时隙核算，再仅把时隙改成 16 位。

**特别容易误判**　把有效位数当成时隙宽度，或把左右时钟的每个跳变都算成一帧。

**交付标准**　给出两组 BCLK 和 WS，并把 bclk、ws 写回图纸网名。若只知道有效位宽，保留条件分支。

### E3　控制口有应答时，播放样本真的到芯片了吗？ <a id="e3"></a>

用 10 分钟画出 ESP32 到 U11 的控制与播放路径。模拟两组记录，地址均应答，时钟相同，发送前均非零，芯片输入解码一组全零、一组匹配。

**特别容易误判**　把录音输出、地址应答或时钟跳变当成播放成功。

**交付标准**　交一份分支判断，前者先查解码方式、发送与线路，后者转查芯片设置和模拟级。都要说明下一项检查。

### E4　功放控制满足要求，仍无声，下一步查哪里？ <a id="e4"></a>

用 12 分钟标记 U11、U13 和扬声器。对照两条模拟记录，控制条件都满足，唯一区别是功放输入有无预期信号。写出最短排查单。

**特别容易误判**　用单个控制电平给整条链路下结论。

**交付标准**　提交一张能交给同事的表，分清实测、推断与待查。隔次换板图再做。若用作团队工具，请用新工单测耗时与误判。

## 换情境独立练习 <a id="quiz"></a>

先单独写下选择、信心、关键证据和会让自己改判的条件。不要提前翻到后面的解析。练习台中也有这组题，看到过解析后请换题复测。

**第 1 题 · E1**　一段裸 PCM 采用紧凑存储，单声道、每秒 24,000 个样本、每个样本 16 位。共 72,000 字节。还没检查样本值。哪项可以写进报告？

- A　时长 3 秒
- B　名义时长 1.5 秒，内容还没核对
- C　时长 1.5 秒，因此可以排除静音

**第 2 题 · E2**　某板的标准 I²S 每帧两个时隙。请判断两条时钟记录。

| 项目 | 数值 |
| --- | --- |
| 采样率 | 24 kHz |
| 时隙 / 有效位 | 32 / 16 位 |
| 位时钟 | 1.536 MHz |
| 字选择完整周期频率 | 24 kHz |

- A　位时钟多了一倍，必须减半
- B　帧频不对，应该是 48 kHz
- C　两条频率与配置相符，仍需核对内容

**第 3 题 · E2**　另一板的图纸同时有显示口 SPI_SCLK 与音频口 AUDIO_SCLK。只知道名称，尚未核对网络连接。如何确定哪条是播放位时钟？

- A　沿主控配置的 bclk 引脚追踪到音频接收端，并核对同组的 WS 与数据线
- B　只要后缀相同就任选一条
- C　显示口也有时钟，所以应把它作为字选择

**第 4 题 · E3**　主控发出已知非零样本。目标地址有应答，时钟满足约定。已确认抓取方向、采样边沿和时隙正确，但音频芯片播放输入解得全零。先查什么？

- A　直接换功放
- B　核对发送缓冲是否真的交给对应通道，再检查输出脚与数据线路
- C　确认地址有应答，直接关单

**第 5 题 · E4**　两台样机都无声，功放供电和控制条件经核实均满足。甲的功放输入与参考一致，乙的功放输入没有目标信号。如何安排优先级？

- A　两台先换扬声器
- B　两台先重配总线
- C　甲先查功放输出和负载，乙先向前查信号在哪里消失

**第 6 题 · E4**　团队在 3 张旧工单上试用了排查表，编写者自己填写更快。负责人准备让全组使用。哪项最能验证价值？

- A　让另一位同事处理未见过的可比工单，记录定位时间、误判和返工
- B　按编写者节省的分钟直接记作现金收入
- C　统计排查表的下载次数

## 一张可以交接的无声排查表 <a id="sheet"></a>

板型与版本 ______　固件版本 ______　测试音与格式 ______　复现条件 ______　记录人及时间 ______

| 位置 | 期望和实测写在一起 | 原始证据位置 | 能排除什么，哪些仍待查 |
|---|---|---|---|
| 播放前缓冲 | 时长、声道、位数、非零样本序列 |  |  |
| 音频芯片控制 | 地址应答、配置返回、支持回读的配置、静音状态 |  |  |
| 节拍 | 位时钟、字选择、槽宽、必要的主时钟 |  |  |
| 音频芯片输入 | 播放方向、对齐方式、目标时隙的实际样本 |  |  |
| 转换输出及功放输入 | 有无预期音频信号 |  |  |
| 功放和负载 | 供电、控制条件、输出、连接及实际听感 |  |  |

最后确认正确的位置 ______　第一次观察到不一致的位置 ______　尚不能排除的解释 ______　下一项最低成本检查 ______

**一次价值验证**　找一个愿意复核的同事，在获准的历史工单中选难度接近、对方没见过的样本，交替用旧流程和这张表。比较找到第一处有证据差异的时间、错误换件与返工，计入填表和复核耗时。若同事能独立复用、总工时下降且误判不增加，再扩大试用。样本少时只报告这些工单的结果。记录省下的工时去向，实际支出和付费另查。

## 对照解析与下一次复测 <a id="answers"></a>

**1　B**　每秒 24,000 × 2 = 48,000 字节。72,000 ÷ 48,000 = 1.5 秒。长度不能证明声音内容。

换一个条件　如果变成双声道交错存放，总字节数相同，时长如何变化？

**2　C**　24,000 × 2 × 32 = 1,536,000 Hz。有效数据只有 16 位，时隙仍占 32 位。WS 每个完整周期对应一帧。

换一个条件　只保留“16 位有效数据”并删除时隙宽度，原判断还能成立吗？

**3　A**　SCLK 可用于不同串行接口。命名是检索线索，引脚连接、接收端和时序才是核实依据。

换一个条件　若多条线都在跳变，什么观测能进一步证明它与目标播放流同步？

**4　B**　首个已观察到的不一致出现在预期源样本与芯片输入之间。先沿这段找差异。功放无法解释上游为何读到全零。

换一个条件　若芯片输入与源一致，下一处需要对照哪一段？

**5　C**　甲已在功放输入看到目标信号，优先检验其后。乙先核对输入来源与前级。这里只能安排排查顺序。

换一个条件　若之后发现甲的输入来自错误测试源，哪些结论须撤回？

**6　A**　旧例有记忆偏差。新工单、独立使用者、时间与质量需要共同验证。若主张现金节省，还需有支出实际减少的记录。

换一个条件　如果耗时下降，但错误换件增加，是否还该推广？

## 教材、规范和工程文档 <a id="refs"></a>

- [01　清华大学出版社《多媒体技术与应用教程》第 3 版，第 3 章目录，§3.2.1～3.2.4、§3.4.2](https://www.tup.tsinghua.edu.cn/booksCenter/bookcatalog?id=08798701)
- [02　得州大学奥斯汀分校 EE445L，Chapter 2 · Digital Sampling](https://users.ece.utexas.edu/~valvano/EE445L/ebook/Chapter2_DigitalSampling.htm)
- [03　Microsoft Learn《音频概念》采样率、位深与 PCM](https://learn.microsoft.com/zh-cn/azure/ai-services/speech-service/concepts/audio-concepts)
- [04　NXP UM11732，I²S bus specification，修订记录及 §1～3](https://www.nxp.com/docs/en/user-manual/UM11732.pdf#page=3)
- [05　乐鑫 Arduino-ESP32，I²S 的英文读法与信号别名](https://docs.espressif.com/projects/arduino-esp32/en/latest/libraries/i2s.html)
- [06　ESP-IDF v5.5.1 · ESP32-S3，I²S 标准模式、时隙与引脚配置](https://docs.espressif.com/projects/esp-idf/zh_CN/v5.5.1/esp32s3/api-reference/peripherals/i2s.html)
- [07　NXP UM10204，I²C-bus 规范，摘要、修订记录与应答机制](https://www.nxp.com/docs/en/user-guide/UM10204.pdf#page=1)
- [08　ESP-IDF v5.5.1 · ESP32-S3，I²C 的 i2c_master_probe](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/peripherals/i2c.html)
- [09　乐鑫板卡管理指南，audio_codec 的控制、数据和可选功放引脚](https://docs.espressif.com/projects/esp-board-manager/zh_CN/latest/references/devices/audio-codec.html)
- [10　乐鑫 ESP32-S3-Korvo-2 V3.1.2 原理图，第 4 页 04_AUDIO，J15、U11、U13](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=4)
- [11　得州大学奥斯汀分校 Embedded Systems – Shape the World，第 13 章，数模转换与声音](https://users.ece.utexas.edu/~valvano/Volume1/E-Book/C13_DACSound.htm)
- [12　Analog Devices，Using the MAXQ3120 in Codec Applications，Codec 的构词与功能](https://www.analog.com/en/resources/technical-articles/using-the-maxq3120-in-codec-applications.html)
- [13　乐鑫 ESP32-S3-Korvo-2 V3.0 使用指南，音频器件分工。仅作概念参考](https://docs.espressif.com/projects/esp-adf/zh_CN/latest/multimedia-boards/dev-boards/user-guide-esp32-s3-korvo-2-v3.0.html)
- [14　Simblee User Guide v2.05，第 14 页，I²C 的口头读法](https://cdn.sparkfun.com/datasheets/IoT/Simblee%20User%20Guide%20v2.05.pdf#page=14)
- [15　Analog Devices 术语表，PCM 的英文展开](https://www.analog.com/en/resources/glossary/pcm.html)
- [16　清华大学出版社，田惠英、林雪芬、唐伟《多媒体技术与应用教程》第 3 版，书目信息和前言](https://www.tup.tsinghua.edu.cn/booksCenter/book_08798701.html)
