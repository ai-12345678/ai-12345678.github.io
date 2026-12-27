# ESP-IDF 术语听读｜55 个常用词怎么读，有什么用？

[分段听读](../audio/index.html#idfwords) · [配套的工程篇](esp-idf-minimum.html)

读法采用工程交流中常听到的说法。分开的字母逐个念，连写的词按英语单词读。横线表示原词就是名称，无需展开。

## 开发框架与工程 · 00:00

| 写法 | 常用读法 | 英文全称或原名 | 中文叫法 | 作用 |
| --- | --- | --- | --- | --- |
| ESP-IDF | E S P，I D F | Espressif IoT Development Framework | 乐鑫物联网开发框架 | 用来编写、编译、烧录和调试乐鑫芯片上的程序 |
| SDK | S D K | Software Development Kit | 开发工具包 | 把开发需要的库、工具和示例放在一起 |
| API | A P I | Application Programming Interface | 编程接口 | 规定程序怎么调用一个功能，比如读取麦克风数据 |
| Firmware | Firmware | — | 固件 | 保存在设备里，负责控制设备运行的程序 |
| Bootloader | Boot Loader | — | 引导程序 | 开机后负责找到并启动要运行的固件 |
| app_main | App Main | — | 应用入口 | 系统准备好以后，从这里开始执行你写的应用逻辑 |

## 读懂项目里的名字 · 01:03

| 写法 | 常用读法 | 英文全称或原名 | 中文叫法 | 作用 |
| --- | --- | --- | --- | --- |
| Component | Component | — | 组件 | 把一组相关功能打包，方便多个工程复用 |
| CMake | C Make | — | 构建工具 | 根据工程里的说明，生成编译和链接所需的构建规则 |
| Kconfig | K Config | — | 配置定义系统 | 规定有哪些功能可以选，以及每个选项的默认值 |
| menuconfig | Menu Config | — | 配置菜单 | 让你在菜单里选择功能和修改参数 |
| sdkconfig | S D K Config | — | 项目配置文件 | 保存当前工程选定的参数 |
| Driver | Driver | — | 驱动 | 把程序发出的操作要求，转成外设能执行的动作 |
| HAL | H A L | Hardware Abstraction Layer | 硬件抽象层 | 把不同芯片上相似的硬件操作，包装成上层容易使用的接口 |

## 芯片、板子与存储 · 02:05

| 写法 | 常用读法 | 英文全称或原名 | 中文叫法 | 作用 |
| --- | --- | --- | --- | --- |
| MCU | M C U | Microcontroller Unit | 单片机，也叫主控 | 运行程序，协调按键、麦克风和扬声器 |
| PCB | P C B | Printed Circuit Board | 印制电路板，俗称板子 | 承载电子元件，用铜线把它们连起来 |
| GPIO | G P I O | General-Purpose Input/Output | 通用输入输出口 | 做输入时可以读按键，做输出时可以控制指示灯 |
| ROM | R O M | Read Only Memory | 只读存储器 | 在这类芯片里，保存出厂时就写好的启动代码等内容 |
| Flash | Flash | Flash Memory | 闪存 | 断电后仍能保留固件、音效和配置 |
| RAM | R A M | Random Access Memory | 运行内存 | 临时存放程序运行时用到的数据，通常断电就会丢失 |
| PSRAM | P S Ram | Pseudo-Static Random-Access Memory | 伪静态内存，板上常叫扩展内存 | 给较大的录音缓存和模型数据提供更多空间 |
| NVS | N V S | Non-Volatile Storage | 非易失存储，在乐鑫工程里常叫键值存储 | 按名字保存小块数据，比如音量和设备设置 |

## 芯片之间怎样传数据 · 03:47

| 写法 | 常用读法 | 英文全称或原名 | 中文叫法 | 作用 |
| --- | --- | --- | --- | --- |
| I2C | I two C，也常读作 I 方 C | Inter-Integrated Circuit | 两线控制总线 | 常用来给音频芯片写配置，或者读取传感器数值 |
| SCL | S C L | Serial Clock | 串行时钟线 | 在这条总线上，给数据传输提供节拍 |
| SDA | S D A | Serial Data | 串行数据线 | 负责传送设备地址和实际数据 |
| I2S | I two S，也常读作 I 方 S | Inter-IC Sound | 数字音频总线 | 在主控和音频芯片之间连续传送数字声音 |
| SPI | S P I | Serial Peripheral Interface | 串行外设接口 | 常用来给屏幕发图像，或者读写外部闪存 |
| UART | U A R T | Universal Asynchronous Receiver/Transmitter | 异步串口，平时常叫串口 | 常用来把开发板的运行日志发到电脑 |

## 数字音频的六个引脚名 · 05:03

| 写法 | 常用读法 | 英文全称或原名 | 中文叫法 | 作用 |
| --- | --- | --- | --- | --- |
| MCLK | M Clock / M C L K | Master Clock | 主时钟 | 为部分音频芯片提供内部工作的时钟基准 |
| BCLK | B Clock / B C L K | Bit Clock | 位时钟 | 每个时钟周期对应一位串行数据的传输 |
| WS | W S | Word Select | 字选择信号 | 在标准双声道音频里，标记当前传的是左声道还是右声道 |
| LRCK | L R Clock / L R C K | Left Right Clock | 左右声道时钟 | 在常见双声道接线图上，它和刚才说的字选择信号通常指同一根线 |
| DOUT | D Out | Data Output | 数据输出端 | 从当前这颗芯片向外发送数字音频 |
| DIN | D In | Data Input | 数据输入端 | 接收其他芯片送来的数字音频。麦克风芯片的输出，就接主控的输入 |

## 系统怎样同时做几件事 · 06:13

| 写法 | 常用读法 | 英文全称或原名 | 中文叫法 | 作用 |
| --- | --- | --- | --- | --- |
| FreeRTOS | Free R T O S | FreeRTOS（RTOS = Real-Time Operating System） | 实时操作系统 | 按优先级等规则安排任务，让收音、播放和联网能协调运行 |
| Task | Task | — | 任务 | 一段能由系统独立安排运行的程序，比如专门负责收音的程序 |
| Queue | Queue，和字母 Q 同音 | — | 队列 | 让一个任务把消息按顺序交给另一个任务 |
| Mutex | Mutex | Mutual Exclusion | 互斥锁 | 让多个任务轮流使用同一个资源，避免同时操作 |
| ISR | I S R | Interrupt Service Routine | 中断服务程序 | 硬件事件发生时，快速响应并通知相关任务 |
| DMA | D M A | Direct Memory Access | 直接内存访问 | 让硬件成批搬运数据，减少处理器逐个搬运样本的工作 |
| Buffer | Buffer | — | 缓冲区 | 暂时存放数据，给接收和处理之间留出周转时间 |

## 声音怎么变成数字 · 07:29

| 写法 | 常用读法 | 英文全称或原名 | 中文叫法 | 作用 |
| --- | --- | --- | --- | --- |
| ADC | A D C | Analog to Digital Converter | 模数转换器 | 把麦克风送来的模拟电信号变成数字样本 |
| DAC | D A C | Digital to Analog Converter | 数模转换器 | 把数字样本变成模拟电信号，供后面的功放和扬声器使用 |
| PCM | P C M | Pulse Code Modulation | 脉冲编码调制，工程里常说原始音频样本 | 用一串数字表示每个采样时刻的声音幅度 |
| Sample Rate | Sample Rate | — | 采样率 | 表示每个声道每秒采样多少次。十六千赫兹，就是每秒一万六千次 |
| Bit Depth | Bit Depth | — | 位深 | 表示用多少位记录一个样本。十六位的一个样本占两个字节 |
| Channel | Channel | — | 声道 | 表示一路独立的声音。单声道是一路，立体声通常有左右两路 |

## 语音处理与联网 · 08:38

| 写法 | 常用读法 | 英文全称或原名 | 中文叫法 | 作用 |
| --- | --- | --- | --- | --- |
| AFE | A F E | Audio Front End | 音频前端 | 在语音识别之前，先把麦克风采到的声音处理一遍 |
| AEC | A E C | Acoustic Echo Cancellation | 声学回声消除 | 利用播放参考，尽量消掉麦克风里收到的设备自己的声音 |
| NS | N S | Noise Suppression | 降噪 | 尽量压低风扇声之类的背景噪声 |
| VAD | V A D | Voice Activity Detection | 语音活动检测，常叫人声检测 | 判断这一小段里有没有人说话，帮助确定一句话的起点和终点 |
| KWS | K W S | Keyword Spotting | 关键词检测 | 监听有没有出现指定的词，常用来做语音唤醒 |
| ASR | A S R | Automatic Speech Recognition | 自动语音识别，俗称语音转文字 | 把说出来的话转换成文字 |
| TTS | T T S | Text to Speech | 语音合成，俗称文字转语音 | 把文字变成可以播放的声音 |
| Wi-Fi | Why-fy | 品牌名，无英文展开式 | 无线局域网技术 | 让设备通过无线网络连接路由器，也可以在局域网里通信 |
| WebSocket | Web Socket | — | 双向通信协议 | 连接建立后，设备可以连续发送声音，服务器也能随时发回识别结果 |

## 术语出处

[乐鑫 ESP-IDF](https://github.com/espressif/esp-idf/tree/v5.5.1) · [I2C](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/peripherals/i2c.html) · [I2S](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/peripherals/i2s.html) · [FreeRTOS](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/system/freertos_idf.html) · [语音前端](https://docs.espressif.com/projects/esp-sr/en/latest/esp32s3/audio_front_end/README.html)
