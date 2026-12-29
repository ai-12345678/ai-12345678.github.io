# ESP32-S3 术语听读｜录音灯亮了，麦克风就录到声音了吗？

[收听第 14 期，点击段落跟读](../audio/index.html#esp32signals) · [对着原理图找引脚](esp32-s3-hardware.html) · [对照第 12 期的播放电路](esp32-audio-playback.html)

如果程序在收到按键事件时就点亮录音灯，哪怕麦克风没接好，灯也能亮。要确认录到了你说的那句话，还得看采样数据。

**读图先找三条线索。** 沿 GPIO 找到灯，沿 I2C 找到音频芯片的配置接口，再沿 I2S 找到录音数据进入 ESP32-S3 的引脚。先查 24 个常用术语，或直接看[第 9 章的实物图与三个硬件名词](#chip-module-board)。

## 供电与引脚

| 术语 | 英文名称 | 逐词解释 | 一句话解释 |
| --- | --- | --- | --- |
| **引脚** | Pin | Pin 引脚 | 引脚是芯片连接外部电路的接点，在原理图上顺着连线就能看出它接到电源、地还是其他器件。 |
| **VCC（集电极供电电压）** | Collector Supply Voltage | Collector 集电极、Supply 供电、Voltage 电压（CC 是集电极供电的传统记号） | VCC 通常标记电源正端，外部电源通过这个引脚为芯片提供工作所需的电能，具体接几伏要查器件手册。 |
| **GND（地）** | Ground | Ground 地（电压参考点） | 电路把 GND 定为 0 V，既用它作为测量电压的基准，也常用它为电流提供返回电源的路径。 |
| **共地** | Common Ground | Common 共用的、Ground 地 | 把两块板的 GND 连在一起，让双方判断高低电平时有共同的电压基准，例如 ESP32 和普通串口模块通信时就需要共地。 |
| **高低电平** | High and Low Logic Levels | High 高、and 和、Low 低、Logic 逻辑、Levels 电平 | 数字电路按电压范围识别高、低电平，通常分别表示 1 和 0，至于哪个电平代表按键按下，则取决于接线。 |
| **GPIO（通用输入输出）** | General-Purpose Input/Output | General 一般的、Purpose 用途（合起来指“通用”）、Input 输入、Output 输出 | 用高低电平直接表示开关状态，作为输入可读取按键是否按下，作为输出可通过限流电阻控制普通 LED（Light-Emitting Diode，发光二极管）亮灭。 |

## 控制与采集

| 术语 | 英文名称 | 逐词解释 | 一句话解释 |
| --- | --- | --- | --- |
| **EN（使能）** | Enable | Enable 启用，使其工作 | 使能信号决定电路能否工作，例如打开功放的 EN 后，功放还要收到音频信号才能驱动喇叭发声。 |
| **RST（复位）** | Reset | Reset 复位，恢复初始状态 | 让芯片回到初始状态，例如屏幕的 RST 若为低电平有效，主控就先拉低它触发复位，再拉高它并初始化屏幕。 |
| **PWM（脉冲宽度调制）** | Pulse Width Modulation | Pulse 脉冲、Width 宽度、Modulation 调制 | 让输出在高低电平间周期性切换，通过改变每个周期内的通电时间来调节屏幕背光亮度或电机转速。 |
| **占空比** | Duty Cycle | Duty 工作时间、Cycle 周期（合起来指工作时间占一个周期的比例） | 一个周期内高电平所占的时间比例，例如高电平点亮的灯每亮 3 毫秒、灭 7 毫秒，占空比就是 30%。 |
| **ADC（模数转换器）** | Analog-to-Digital Converter | Analog 模拟、to 转为、Digital 数字、Converter 转换器 | 把模拟电压转换成数字，例如录音时 ES7210 定时测量麦克风输出的电压，得到一串音频采样值。 |
| **DAC（数模转换器）** | Digital-to-Analog Converter | Digital 数字、to 转为、Analog 模拟、Converter 转换器 | 把一串数字采样值转换成随时间变化的模拟电压，例如播放时 ES8311 将这个信号送给功放，再由功放驱动喇叭。 |

## 芯片之间怎样传数据

| 术语 | 英文名称 | 逐词解释 | 一句话解释 |
| --- | --- | --- | --- |
| **通信协议** | Communication Protocol | Communication 通信、Protocol 协议 | 通信双方约定怎样传递和解释数据，例如哪些位表示设备地址、哪些位是要写入的数据，以及如何确认收到数据。 |
| **时序** | Timing | Timing 时序，指信号变化的时间安排 | 规定信号何时变化、保持多久以及何时读取，例如约定在时钟由低变高的一刻读取数据，发送方就要提前让数据线上的电平保持稳定。 |
| **寄存器** | Register | Register 寄存器 | 芯片内部可按地址访问的小存储单元，主控可通过读写它来查询状态或设置参数，例如调整 ES8311 的播放音量。 |
| **I2C（两线总线）** | Inter-Integrated Circuit | Inter- 在……之间、Integrated 集成的、Circuit 电路 | 主机用设备地址选择芯片，双方按时钟线 SCL（Serial Clock）的节拍在数据线 SDA（Serial Data）上传输数据，接收方在每个字节后用应答位表示是否确认接收。 |
| **SPI（串行外设接口）** | Serial Peripheral Interface | Serial 串行、Peripheral 外设、Interface 接口 | 主机通常用片选线 CS（Chip Select）选中设备，再按时钟节拍逐位收发数据，例如刷新屏幕时连续发送像素的颜色值。 |
| **UART（通用异步收发器）** | Universal Asynchronous Receiver/Transmitter | Universal 通用的、Asynchronous 异步的、Receiver 接收器、Transmitter 发送器 | 双方约好波特率，用起始位和停止位标记每组数据的边界，无需额外的时钟线，常用于把 ESP32 的运行日志发给电脑。 |
| **I2S（数字音频接口）** | Inter-IC Sound（Inter-Integrated Circuit Sound） | Inter- 在……之间、IC 集成电路（Integrated 集成的、Circuit 电路）、Sound 声音 | 连续传输录音或播放的数字采样值，标准立体声模式下，位时钟 BCLK（Bit Clock）控制每一位的节奏，字选择信号 WS（Word Select）区分左右声道。 |
| **SDMMC（存储卡接口）** | Secure Digital / MultiMediaCard | Secure 安全的、Digital 数字的、Multi 多、Media 媒体、Card 卡 | 主控按时钟节拍在命令线上指定要读写的存储块，再通过数据线传输内容，例如把录音写入 TF 卡（TransFlash），这类卡也可通过 SPI 连接。 |

## 音频中的“点”和“帧”

| 术语 | 英文名称 | 逐词解释 | 一句话解释 |
| --- | --- | --- | --- |
| **采样点** | Sample | Sample 样本，这里指一个采样值 | 某个声道在某一时刻记录的一个声音幅度值，把连续的采样点按时间顺序画出来，就能看到音频波形。 |
| **采样率** | Sample Rate | Sample 采样、Rate 速率 | 每个声道每秒采样的次数，例如 16 kHz 表示每秒采样 16,000 次，也就是每毫秒采集 16 个点。 |
| **音频帧（算法）** | Audio Frame | Audio 音频、Frame 帧 | 在音频算法中，一帧就是由多个连续采样点组成的一小段音频，例如把 16 kHz 单声道录音按 20 毫秒分帧，每帧就有 320 个采样点。 |
| **I2S 帧（标准双声道）** | I2S Frame | I2S 数字音频接口、Frame 帧 | 标准双声道 I2S 的一帧包含同一采样时刻的左、右声道各一个采样值，采样率为 16 kHz 时每秒传 16,000 帧。 |

> 在 16 kHz 双声道录音中，**一个 20 毫秒的算法帧对应 320 个 I2S 帧**，左右声道各有 320 个采样点。

<a id="chip-module-board"></a>

## 第 9 章　芯片、模组、开发板有什么区别？

[第 14 期](../audio/index.html#esp32signals) · 完整音频 10:20 起，网页可点第 9 章首段 · [放大实物图](../assets/esp32-s3-hardware/devkit-board.png)

![乐鑫 ESP32-S3-DevKitC-1 v1.1 实物图，左侧的小板是模组，右侧是 USB 接口和按键](../assets/esp32-s3-hardware/devkit-board.png)

*对照[乐鑫开发板实物图](https://docs.espressif.com/projects/esp-dev-kits/zh_CN/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html)从外往里看，整块板是开发板，左侧带银色屏蔽罩的小板是模组，主控芯片藏在罩内。下表以这款开发板的 N16R8 配置为例。*

| 术语 | 英文名称 | 逐词解释 | 一句话解释 |
| --- | --- | --- | --- |
| **芯片** | Chip | Chip 芯片 | **ESP32-S3R8** 是这套配置中运行程序的主控芯片，集成了处理器、无线通信和多种外设。 |
| **模组** | Module | Module 模组，也叫模块 | **ESP32-S3-WROOM-1-N16R8** 把主控芯片、晶振、闪存和板载天线等集成在一块小板上，可以直接焊到玩具主板上。 |
| **开发板** | Development Board | Development 开发、Board 板 | **ESP32-S3-DevKitC-1-N16R8** 在模组外加上供电电路、USB 接口、按键和排针，方便连接电脑、烧录固件和调试。 |

**行业里怎么说？** “主控”指负责控制整机的芯片。这里的主控属于 SoC（System on Chip，System 系统、on 在……上、Chip 芯片），中文叫片上系统。开发板常简称 Dev Board，型号中的 DevKit 来自 Development Kit（开发套件）。有些开发板直接把主控芯片焊在板上，省去了模组这一层。

**为什么同事还要问板子版本？** 同样叫 DevKitC-1，初版的 RGB 彩灯接 GPIO48，v1.1 版改接 GPIO38。看芯片能做什么，查[芯片手册](https://documentation.espressif.com/esp32-s3_datasheet_cn.pdf)。看哪些脚能引出来，查[模组手册](https://documentation.espressif.com/esp32-s3-wroom-1_wroom-1u_datasheet_cn.pdf)。要确认灯和按键接到哪里，就找[对应版本的整板原理图](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-DevKitC-1_V1.1_20221130.pdf#page=2)。

## 用一段录音自测

**灯亮了，I2C 也有地址应答，下一步查什么？** 地址应答说明总线上有器件响应。录一段“安静、说出一二三、再安静”的声音，查看目标麦克风声道的采样值是否随说话明显变化，再回放同一段录音，确认听到的是“一二三”。

**录了 20 毫秒，为什么程序收到 640 个采样值？** 若采样率是 16 kHz，标准双声道每个声道有 16,000 × 0.020 = 320 个采样点，左右合计 640 个值，仍然只有 20 毫秒。

## 对照原始资料

- [乐鑫 ESP32-S3-Korvo-2 V3.1 板卡指南](https://docs.espressif.com/projects/esp-adf/en/latest/multimedia-boards/dev-boards/user-guide-esp32-s3-korvo-2.html) · 在引脚分配表里对照 ES7210 和 ES8311 的时钟线与数据线。
- [ESP-IDF v5.5.1 外设指南](https://docs.espressif.com/projects/esp-idf/zh_CN/v5.5.1/esp32s3/api-reference/peripherals/index.html) · 按接口名查 ESP32-S3 的驱动和示例。
- NXP 总线规范 · [I2C 地址与应答](https://www.nxp.com/docs/en/user-guide/UM10204.pdf) · [I2S 时钟、字选择与数据](https://www.nxp.com/docs/en/user-manual/UM11732.pdf)
