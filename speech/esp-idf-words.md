# ESP-IDF 术语听读｜UART 为什么叫串口？拆开讲懂 55 个词

[从任一段开始听](../audio/index.html#idfwords) · [配套工程篇](esp-idf-minimum.html)

第 09 期 · 35 分 55 秒 · 12 章 · 55 词。时间按完整版 MP3 标注。网页分段朗读可以直接点选对应的句子。

缩写先看英文全称，再听它如何用于小鸭子的电路和程序。普通单词、函数名和品牌名沿用原名，无需逐字母展开。

## 01　UART 为什么叫串口 · 00:00

串行说的是比特排队走，串口是串行通信接口的简称。Universal 表示通用，Asynchronous 表示异步，Receiver 和 Transmitter 分别负责接收和发送。工程师说“看串口日志”时，多半指这套接口。接收端每帧借起始位重新计时，帧内误差过大仍可能读错。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 00:00 | **UART** · U-art 或 U A R T | Universal Asynchronous Receiver/Transmitter | 通用异步收发器，常说的串口。常用来把开发板的运行日志发到电脑。 |

## 02　SPI 的外设是谁 · 02:43

Serial 是串行，Peripheral 是围绕主控协作的外设，Interface 是接口。以常规 SPI 刷屏为例，CS 选中屏幕，SCLK 给出节拍，MOSI 把像素送过去。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 02:43 | **SPI** · S P I | Serial Peripheral Interface | 串行外设接口。常用来给屏幕发图像，或者读写外部闪存。 |

## 03　I²C 里的二从哪儿来 · 04:28

Inter 是“在……之间”，Integrated Circuit 即集成电路，简称 IC。相邻的两个 I 写成 I²。这种总线恰好也用两根信号线，上标 ² 数的是字母。主控先用设备地址选芯片，再按芯片协议读写寄存器。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 04:28 | **I2C** · I two C，也常读作 I 方 C | Inter-Integrated Circuit | 集成电路间总线。常用来给音频芯片写配置，或者读取传感器数值。 |
| 05:24 | **SCL** · S C L | Serial Clock | 串行时钟线。在这条总线上，给数据传输提供节拍。 |
| 05:52 | **SDA** · S D A | Serial Data | 串行数据线。负责传送设备地址和实际数据。 |

## 04　I²S 为什么专门传声音 · 06:53

Inter-IC 表示芯片之间，Sound 点出了用途。普通话里常叫数字音频接口。它可以传单声道声音。用 I²C 写音量参数、用 I²S 送 PCM 是常见分工。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 06:53 | **I2S** · I two S，也常读作 I 方 S | Inter-IC Sound | 芯片间数字音频总线。在主控和音频芯片之间连续传送数字声音。 |

## 05　音频接口的六个引脚名 · 08:47

先区分主时钟、位时钟和左右声道时钟。标准双声道 I²S 以 16 kHz 采样，每帧两个 16 位时隙，BCLK 是 512 kHz。若每时隙换成 32 位，BCLK 就是 1.024 MHz。即使软件只取一路，也要按实际线上时隙计算。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 08:47 | **MCLK** · M Clock / M C L K | Master Clock | 主时钟。为部分音频芯片提供内部工作的时钟基准。 |
| 09:23 | **BCLK** · B Clock / B C L K | Bit Clock | 位时钟。每个时钟周期对应一位串行数据的传输。 |
| 09:48 | **WS** · W S | Word Select | 字选择信号。在标准双声道音频里，标记当前传的是左声道还是右声道。 |
| 10:14 | **LRCK** · L R Clock / L R C K | Left Right Clock | 左右声道时钟。在常见双声道接线图上，它和刚才说的字选择信号通常指同一根线。 |
| 11:06 | **DOUT** · D Out | Data Output | 数据输出端。从当前这颗芯片向外发送数字音频。 |
| 11:31 | **DIN** · D In | Data Input | 数据输入端。接收其他芯片送来的数字音频。麦克风芯片的输出，就接主控的输入。 |

## 06　主控、板子和存储 · 11:57

单片机把处理器、片内存储和外设控制器集成在一起。模组还可以集成闪存等元件。以 ESP32-S3-WROOM-1-N16R8 为例，16 MB Flash 和 8 MB PSRAM 用途不同。RAM 的 Random 指按地址直接找，不要求从头读到尾。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 11:57 | **MCU** · M C U | Microcontroller Unit | 单片机，也叫主控。运行程序，协调按键、麦克风和扬声器。 |
| 12:36 | **PCB** · P C B | Printed Circuit Board | 印制电路板，俗称板子。承载电子元件，用铜线把它们连起来。 |
| 13:07 | **GPIO** · G P I O | General-Purpose Input/Output | 通用输入输出口。做输入时可以读按键，做输出时可以控制指示灯。 |
| 13:41 | **ROM** · Rom 或 R O M | Read Only Memory | 只读存储器。在这类芯片里，保存出厂时就写好的启动代码等内容。 |
| 14:10 | **Flash** · Flash | Flash Memory | 闪存。断电后仍能保留固件、音效和配置。 |
| 14:43 | **RAM** · Ram 或 R A M | Random Access Memory | 运行内存。临时存放程序运行时用到的数据，通常断电就会丢失。 |
| 15:18 | **PSRAM** · P S Ram | Pseudo-Static Random-Access Memory | 伪静态随机存取存储器。给较大的录音缓存和模型数据提供更多空间。 |
| 16:19 | **NVS** · N V S | Non-Volatile Storage | 非易失存储，在乐鑫工程里常叫键值存储。按名字保存小块数据，比如音量和设备设置。 |

## 07　从开发框架到开机入口 · 16:53

Framework 着眼于组织整个工程，Kit 着眼于开发时拿到的工具，Interface 着眼于调用时双方要遵守的约定。开机时先执行启动代码，进入应用后才会调用 app_main。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 16:53 | **ESP-IDF** · E S P，I D F | Espressif IoT Development Framework | 乐鑫物联网开发框架。用来编写、编译、烧录和调试乐鑫芯片上的程序。 |
| 17:26 | **SDK** · S D K | Software Development Kit | 开发工具包。把开发需要的库、工具和示例放在一起。 |
| 17:54 | **API** · A P I | Application Programming Interface | 应用程序编程接口。规定程序怎么调用一个功能，比如读取麦克风数据。 |
| 18:27 | **Firmware** · Firmware | Firmware | 固件。保存在设备里，负责控制设备运行的程序。 |
| 18:55 | **Bootloader** · Boot Loader | Bootloader | 引导程序。开机后负责找到并启动要运行的固件。 |
| 19:24 | **app_main** · App Main | app_main | 应用入口。系统准备好以后，从这里开始执行你写的应用逻辑。 |

## 08　工程里的英文名字 · 19:52

把配置过程想成点菜。Kconfig 定义有哪些选项，menuconfig 让你选择，sdkconfig 保存选好的结果。HAL 中的 Abstraction 指提炼共同操作，让上层少操心寄存器差别。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 19:52 | **Component** · Component | Component | 组件。把一组相关功能打包，方便多个工程复用。 |
| 20:16 | **CMake** · C Make | CMake | 构建工具。根据工程里的说明，生成编译和链接所需的构建规则。 |
| 20:43 | **Kconfig** · K Config | Kconfig | 配置定义系统。规定有哪些功能可以选，以及每个选项的默认值。 |
| 21:11 | **menuconfig** · Menu Config | menuconfig | 配置菜单。让你在菜单里选择功能和修改参数。 |
| 21:35 | **sdkconfig** · S D K Config | sdkconfig | 项目配置文件。保存当前工程选定的参数。 |
| 22:03 | **Driver** · Driver | Driver | 驱动。把程序发出的操作要求，转成外设能执行的动作。 |
| 22:31 | **HAL** · H A L | Hardware Abstraction Layer | 硬件抽象层。把不同芯片上相似的硬件操作，包装成上层容易使用的接口。 |

## 09　谁安排收音、播放和联网 · 23:05

实时强调赶上截止时间。队列用来传递消息，互斥锁控制谁能独占共享资源。DMA 允许硬件成批搬运数据，CPU 还要设置缓冲、处理完成通知。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 23:05 | **FreeRTOS** · Free R T O S | FreeRTOS（RTOS = Real-Time Operating System） | 实时操作系统。按优先级等规则安排任务，让收音、播放和联网能协调运行。 |
| 23:36 | **Task** · Task | Task | 任务。一段能由系统独立安排运行的程序，比如专门负责收音的程序。 |
| 24:01 | **Queue** · Queue，和字母 Q 同音 | Queue | 队列。让一个任务把消息按顺序交给另一个任务。 |
| 24:30 | **Mutex** · Mutex | Mutual Exclusion | 互斥锁。让多个任务轮流使用同一个资源，避免同时操作。 |
| 25:01 | **ISR** · I S R | Interrupt Service Routine | 中断服务程序。硬件事件发生时，快速响应并通知相关任务。 |
| 25:34 | **DMA** · D M A | Direct Memory Access | 直接内存访问。让硬件成批搬运数据，减少处理器逐个搬运样本的工作。 |
| 26:11 | **Buffer** · Buffer | Buffer | 缓冲区。暂时存放数据，给接收和处理之间留出周转时间。 |

## 10　声音里的数字分别指什么 · 26:47

Analog 和 Digital 的顺序决定转换方向。16 kHz、16 位、单声道紧密存放的 PCM，每 20 ms 有 320 个样本，合 640 字节。加上文件头、填充或额外声道后，要另算总大小。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 26:47 | **ADC** · A D C | Analog to Digital Converter | 模数转换器。把麦克风送来的模拟电信号变成数字样本。 |
| 27:18 | **DAC** · D A C | Digital to Analog Converter | 数模转换器。把数字样本变成模拟电信号，供后面的功放和扬声器使用。 |
| 27:48 | **PCM** · P C M | Pulse Code Modulation | 脉冲编码调制，工程里常说原始音频样本。用一串数字表示每个采样时刻的声音幅度。 |
| 28:21 | **Sample Rate** · Sample Rate | Sample Rate | 采样率。表示每个声道每秒采样多少次。十六千赫兹，就是每秒一万六千次。 |
| 28:51 | **Bit Depth** · Bit Depth | Bit Depth | 位深。表示用多少位记录一个样本。十六位的一个样本占两个字节。 |
| 29:18 | **Channel** · Channel | Channel | 声道。表示一路独立的声音。单声道是一路，立体声通常有左右两路。 |

## 11　小鸭子怎么分清谁在说话 · 29:48

Front End 在这里指识别前处理声音的环节。AEC 利用播放参考处理设备自己的回声，NS 抑制噪声，VAD 判断有没有人说话。听“别开灯”时先对比切句前后，查明“别”在哪一步丢掉。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 29:48 | **AFE** · A F E | Audio Front End | 音频前端。在语音识别之前，先把麦克风采到的声音处理一遍。 |
| 30:18 | **AEC** · A E C | Acoustic Echo Cancellation | 声学回声消除。利用播放参考，尽量消掉麦克风里收到的设备自己的声音。 |
| 31:16 | **NS** · N S | Noise Suppression | 降噪。尽量压低风扇声之类的背景噪声。 |
| 31:48 | **VAD** · V A D | Voice Activity Detection | 语音活动检测，常叫人声检测。判断这一小段里有没有人说话，帮助确定一句话的起点和终点。 |
| 32:42 | **KWS** · K W S | Keyword Spotting | 关键词检测。监听有没有出现指定的词，常用来做语音唤醒。 |

## 12　一句话怎样去云端再回来 · 33:13

Wi-Fi 让设备接入无线局域网，WebSocket 在已建立的连接上传递双向消息。ASR 把说话声转成文字，TTS 再把准备好的文字转成语音。

| 时间 | 写法与读音 | 英文全称或原名 | 中文叫法和用途 |
| --- | --- | --- | --- |
| 33:13 | **Wi-Fi** · Why-fy | 品牌名，无英文展开式 | 无线局域网技术。让设备通过无线网络连接路由器，也可以在局域网里通信。 |
| 33:44 | **WebSocket** · Web Socket | WebSocket | 全双工消息通信协议。连接建立后，设备可以连续发送声音，服务器也能随时发回识别结果。 |
| 34:11 | **ASR** · A S R | Automatic Speech Recognition | 自动语音识别，俗称语音转文字。把说出来的话转换成文字。 |
| 34:43 | **TTS** · T T S | Text to Speech | 语音合成，俗称文字转语音。把文字变成可以播放的声音。 |

## 术语出处

- [ESP-IDF 部件和构建](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-guides/build-system.html) · [应用启动](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-guides/startup.html) · [FreeRTOS](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/system/freertos_idf.html)
- [UART](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/peripherals/uart.html) · [UART 时钟误差](https://www.analog.com/en/resources/technical-articles/determining-clock-accuracy-requirements-for-uart-communications.html) · [SPI](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/peripherals/spi_master.html)
- [I²C 总线规范](https://www.nxp.com/docs/en/user-guide/UM10204.pdf) · [I²S 总线规范](https://www.nxp.com/docs/en/user-manual/UM11732.pdf) · [ESP32-S3 的 I²S 时钟](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/peripherals/i2s.html)
- [ESP32-S3 模组规格](https://documentation.espressif.com/esp32-s3-wroom-1_wroom-1u_datasheet_en.pdf) · [语音前端](https://docs.espressif.com/projects/esp-sr/en/latest/esp32s3/audio_front_end/README.html) · [WebSocket 协议](https://www.rfc-editor.org/rfc/rfc6455.html)
