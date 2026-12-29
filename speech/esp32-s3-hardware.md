# ESP32-S3 硬件架构与原理图入门

板上有两盏灯。一盏插上电就亮，另一盏能用程序换颜色。翻开原理图，怎样看出哪盏灯由 ESP32 控制？先找出这两条线，再用同样的方法追到复位按键、麦克风和扬声器。

**跟图练习**　[打开 10 页图解练习册](../assets/esp32-s3-hardware/schematic-workbook.pdf) · <a href="../assets/esp32-s3-hardware/schematic-workbook.pdf" download="ESP32-S3-原理图跟读练习册.pdf">下载练习册 PDF</a> · [ESP32 专题练习册](../audio/esp32-practice.html)

**快速定位**　[认元件与网名](#symbols) · [第一天，读懂一盏灯](#led) · [第二天，从喇叭找主控](#amp) · [第三天，独立读图](#checklist)

![DevKitC-1 v1.1 实物，左侧是模组，右边是复位和启动按键以及两个 USB 口](../assets/esp32-s3-hardware/devkit-board.png)

*图 1　[乐鑫 DevKitC-1 v1.1 实物图](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html)。先找中间偏下的白色方灯 RGB LED。* · [放大查看](../assets/esp32-s3-hardware/devkit-board.png)

有纸和笔就能完成下面的读图题。先看练习册第 1～3 页，再打开官方原理图，用网名搜索同一根线。下文的电路局部图摘自乐鑫原理图，黄色标记用于提示阅读位置。

| 练习板 | 打开哪一页 | 先搜哪个词 |
|---|---|---|
| [DevKitC-1 v1.1 实物与排针](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html) | [第 1 页框图](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-DevKitC-1_V1.1_20221130.pdf#page=1)和[第 2 页原理图](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-DevKitC-1_V1.1_20221130.pdf#page=2) | `GPIO38` |
| [Korvo-2 音频板说明](https://docs.espressif.com/projects/esp-adf/en/latest/multimedia-boards/dev-boards/user-guide-esp32-s3-korvo-2.html) | Rev 3.1.2 的[第 2 页主控](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=2)、[第 4 页音频](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=4)、[第 6 页按键](https://dl.espressif.com/dl/schematics/SCH_ESP32-S3-Korvo-2_V3.1.2_20240116.pdf#page=6) | `PA_CTRL` |

这两块板用于教学。仅凭 ESP32-S3-WROOM-1-N16R8 这样的模组型号，无法确定载板接线。即使同是 DevKitC-1，初版彩灯用 GPIO48，v1.1 改为 GPIO38。换板先看右下角标题栏的板名、Rev 和日期。

## 一、硬件架构最小知识集

### 1. 从外向内看三层

| 层次 | 实物里怎么看 | 这一层决定什么 |
|---|---|---|
| 整板 Board | 拿在手中的整块 PCB，含连接器、供电、按键及其他芯片 | 麦克风、功放、灯分别接到哪里，哪些 GPIO 已被占用 |
| 模组 Module | 板上带金属屏蔽罩的小板，常印着 WROOM | 对外焊盘、天线、Flash 和 PSRAM 组合、哪些脚已经内部使用 |
| 芯片 SoC | 屏蔽罩内的 ESP32-S3 | CPU、存储控制器、无线功能、GPIO 和 I²C、I²S 等硬件外设 |

**为什么排针上有 IO35，却不能直接使用？** ESP32-S3-WROOM-1-N16R8 的 16 MB Flash 掉电后保留程序和数据，8 MB PSRAM 供运行时使用。该模组的八线 PSRAM 已占用 IO35、IO36、IO37。即使通用开发板图纸把这些脚画到了排针上，也不能据此把它们分配给新外设。查[模组数据手册表 1-1、第 3 章引脚说明与脚注](https://documentation.espressif.com/esp32-s3-wroom-1_wroom-1u_datasheet_en.pdf)。

### 2. 先分清手里的图能回答什么

| 资料 | 只用它回答一个问题 |
|---|---|
| 框图 Block Diagram | 整机由哪些模块组成，哪些模块交换信号？ |
| 原理图 Schematic | 哪颗器件的哪只脚，经过什么，连到哪里？ |
| PCB 布局图与丝印 Silkscreen | 板子上哪个实物是它，1 脚在哪里？图纸左右和实物左右可以完全不同。 |
| 物料清单 BOM 和装配图 | 这批板实际装了哪种器件，哪些位置留空？ |
| 数据手册 Datasheet | 某只脚允许多少电压、高还是低有效、需要什么时序？ |
| 板级支持包 BSP | 软件按什么引脚、方向和极性驱动？可用于和原理图交叉核对。 |

### 3. 看整板时，只追五类连接

| 连接 | 从哪里找起 | 想清楚的一件事 |
|---|---|---|
| 供电与回流 | VBUS、5V、3V3、VDD、GND | 电从哪里来，经谁稳压，从哪里回去？ |
| 复位与启动 | EN、CHIP_PU、BOOT、IO0 | 谁决定开始运行，谁决定从哪里启动？ |
| 配置与控制 | SDA、SCL、PA_CTRL、RESET | 谁改寄存器，谁控制开关？ |
| 时钟与同步 | 晶振、MCLK、BCLK/SCLK、LRCK/WS | 谁给节拍，设备如何对齐位和声道？ |
| 数据与模拟信号 | DIN、DOUT、TX、RX、MIC、OUTP/N | 数据向哪边走，在哪颗芯片从数字变成模拟，或者反过来？ |

对于音频板，**数字样本、模拟音频和扬声器驱动是三段不同的信号**。ESP32 发给 ES8311 的是一串数字。ES8311 把它转换成小信号，功放再从电源取得能量驱动喇叭。

### 4. 第一张图只认这些符号 <a id="symbols"></a>

| 例子 | 名称 | 读法 |
|---|---|---|
| U4、U13 | 芯片或模组 | U4 是整张图中某个器件的编号，称为位号。框里的 EN 是脚的功能名，旁边 3 是它的引脚号。本文用 U4.3 简写。 |
| R11、R24 | 电阻 Resistor | 锯齿或细长方框。5.1K 是 5100 Ω，0(1%) 表示标称 0 Ω 的连接位。是否装上要核对实物。 |
| C6 | 电容 Capacitor | 两块极板。1 µF 等于 1000 nF。跨在供电与地之间常用于去耦，串在模拟音频线上常用于隔直。 |
| D1、D5、D6 | 二极管 Diode、发光二极管 LED | 先看型号和连接。D1 在供电路径，D5 指示供电，D6 还有数据输入。 |
| J3、SW1、TP27 | 连接器、开关、测试点 | 排针要先找 1 脚。开关画的是常态。TP 通常给测量留接触位置。 |
| Q、L、Y | 常见为晶体管、电感、晶体 | 字母能提示类别。具体功能和是否替换成跳线要看标值、型号和装配情况。 |
| GND、AGND、PA_GND | 地、模拟地、功放地 | 电压需要参考点。不同地网要查如何相连，不能看到 GND 结尾就自行短接。 |

**看线的规则**

1. 沿线先找端点。图上的线表示电气连接，长度和走向不代表实物距离，线色也不表示正负。
2. 十字交叉有实心圆点才转弯。本册两张图中，没有圆点的十字交叉互不相连。线在另一根线上结束形成 T 形时也要看清接点。
3. 线到一串字就停了，读出它的**网名 Net Label**。Mac 用 Command + F 搜索，逐个核对结果。跨页先确认全局标签、端口或层级关系。单搜 GPIO1 还可能命中 GPIO10。
4. 遇到电阻、开关或电容就停一次，分别记录两侧网名。两个网络可能经 0 Ω 电阻导通，设计图上仍分成两段。电容两端也不能当成一根直流导线。
5. 引脚末端画叉一般表示有意不接。器件值后写 NC、DNP 或 DNI 时核对图例和装配表。这套图里 R112 等位置标 NC，按预留未装分析。引脚名 NC 另外表示该脚不接。

### 5. 只需要三条电路直觉

- **电压看两点，电流看回路。** 说“这个脚 3.3 V”，通常默认相对本电路的 GND。顺着电源、负载、回流路径找一圈，才知道电流能否流动。
- **电阻看位置。** 串在灯前通常限流。接信号和电源之间叫上拉，接信号和地之间叫下拉。上拉和下拉让无人驱动时的电平可预测。用欧姆定律估算电流，I = U / R。
- **电容看变化。** 电容两端电压不能瞬间跳变。它能在芯片突然需要电流时短暂供给，也能与电阻配合使复位电压缓慢变化。看见电容，先问它跨在哪两个网络之间。

## 二、第一天，沿着一根线找起点和终点

### 练习 1，用十分钟读懂一盏灯 <a id="led"></a>

打开 DevKitC-1 第 2 页，放大到能读清小字。**先看中间下方的 D6，暂时忽略其余电路。**

![D6 的 DIN 通过 RGB_CTRL 和电阻 R17 接到 GPIO38](../assets/esp32-s3-hardware/devkit-rgb.png)

*图 2　DevKitC-1 第 2 页局部。先从 D6 右上方的 2 脚开始。* · [放大查看](../assets/esp32-s3-hardware/devkit-rgb.png)

1. 在 D6 框内找到 DIN。它旁边有个 2，表示灯的第 2 脚。从这里沿线向右、向上再往左，遇到 RGB_CTRL。
2. 继续向左，穿过 R17，网名变成 GPIO38。再搜 GPIO38，找到上方的 U4 和右侧的 J3。
3. U4 框内写 IO38，框边写 31。前者是芯片功能编号，后者是模组焊盘号。J3 旁写 10，表示第 10 针也接入了这条线。
4. 看剩下三只脚。D6.3 接 VCC_3V3，D6.1 接 GND，D6.4 是 DOUT，打叉未接。这样就读完了整颗灯。

| 在做什么 | 应该用哪个数字 |
|---|---|
| 程序控制彩灯 | GPIO38 |
| 查 WROOM 模组焊盘 | U4 的 31 脚 |
| 在开发板的排针找这根线 | J3 的 10 脚 |
| 查彩灯数据输入 | D6 的 2 脚 |

**判断一下，拔掉 J3 上的外接线会切断彩灯信号吗？** J3 是分支，信号从模组经 R17 到灯，不需要先通过排针。D6 是可寻址彩灯，需要按器件协议送数据。再找 D5，它前面只有供电和限流电阻，无法像 D6 一样用 GPIO 指定颜色。

### 练习 2，追一遍上电路径

从模组的 U4.2 倒着找，直到 USB 口。然后顺着下面的表核对。

| 经过哪里 | 作用 |
|---|---|
| J2.1 经 D1，或者 J4.1 经 D7 | 两路 USB 供电汇入 VCC_5V |
| U2.3 VIN 到 U2.2 / U2.4 VOUT | 稳压，输出 VCC_3V3 |
| VCC_3V3 经 R24 到 ESP_3V3 | 通过一颗 0 Ω 电阻送往模组 |
| ESP_3V3 到 U4.2 | 模组电源输入，再找 U4.1、U4.40 和接地焊盘的回流连接 |

![VCC_3V3 经 R24 到 ESP_3V3，再接入 U4 的第 2 脚](../assets/esp32-s3-hardware/devkit-power.png)

*图 3　DevKitC-1 第 2 页局部。R24 两侧的电源网名不同。* · [放大查看](../assets/esp32-s3-hardware/devkit-power.png)

**电源指示灯亮，能证明模组有电吗？** 假设只从 USB 供电，R24 未焊且没有其他供电路径。D5 接在 R24 上游，仍可能亮。U4 的供电却已经断开。记下这个差异，以后看到亮灯但无启动日志时，先分清哪一段供电有证据。

### 练习 3，画出 RESET 的松开与按下

DevKitC-1 第 2 页右下角找 SW2。它一头接 GND，另一头叫 CHIP_PU。沿网名能找到 U4.3 的 EN、上拉电阻 R5 和电容 C6。

![SW1 将 GPIO0 接地，SW2 将 CHIP_PU 接地](../assets/esp32-s3-hardware/devkit-keys.png)

*图 4　DevKitC-1 第 2 页局部。先遮住两个按键的名称，只读它们右侧的网名。* · [放大查看](../assets/esp32-s3-hardware/devkit-keys.png)

| 状态 | 电气变化 | 结果 |
|---|---|---|
| 松开，且无其他驱动 | R5 将 EN 拉高 | 芯片可以工作 |
| 按下 | SW2 把 EN 接地，经过 R5 的稳态电流约为 3.3 / 10000 A | 保持复位 |
| 松手 | R5 给 C6 充电，EN 逐渐升高 | 达到门限后解除复位 |

换看 SW1。它拉低 GPIO0，GPIO0 在复位释放时参与启动模式选择。通常按住 BOOT、按下再松开 RESET、最后放开 BOOT。GPIO46 也要满足悬空或低电平等下载条件。详见[启动模式](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/advanced-topics/boot-mode-selection.html)和[硬件设计检查表](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html)。

**可选实物验证，仅适用于已确认版本的低压 DevKitC-1。**拔掉 USB、电池、外设和所有供电，确认无残压，再按[万用表说明](https://media.fluke.com/5e6cbe83-ebd6-4a1b-92d3-b10800bee0de_original%20file.pdf#page=22)使用通断档。黑笔接 COM，红笔接 V/Ω。量 J3.14 的 GPIO0 与 J3.1 的 GND，比较 BOOT 松开和按下。按下应接近直通，松开时板上其他支路可能影响读数。不要带电测通断，不确定时只做纸面练习。

## 三、第二天，换一张图也能看懂

先用练习册第 6 页确认自己能独立追 J2、J4 的 D+ 和 D−。两口都能供电，J2 的数据经过 CP2102N，J4 的数据直达 GPIO19、20。随后切换到 Korvo-2 Rev 3.1.2。

### 练习 4，从喇叭座反推主控 <a id="amp"></a>

在第 4 页左下找 J19。喇叭两端分别走到 PA_OUTL+ 和 PA_OUTL−，经 L3、L4 对应 U13 的 8、5 脚。**两端都是功放输出，不能把负端直接接地。**

![NS4150 功放 U13 的 CTRL、输入和输出，以及扬声器插座 J19](../assets/esp32-s3-hardware/korvo-amp.png)

*图 5　Korvo-2 Rev 3.1.2 第 4 页局部。从右下角 J19 的 1、2 脚往回找。* · [放大查看](../assets/esp32-s3-hardware/korvo-amp.png)

| 在 U13 上找 | 如何向前追 | 这一步能确认什么 |
|---|---|---|
| 6 脚 VCC | PA_PVDD1 经 R129 到 VCC_5V | 功率从哪里来 |
| 1 脚 CTRL | 第 4 页 PA_CTRL，去第 2 页找 R435、ESP_IO48、U20.25 | 哪个 GPIO 管开关，R130 把默认电平拉向低 |
| 3、4 脚 IN+、IN− | PA_INL+、PA_INL− 经电阻、电容回到 DAC_AOUTLP、DAC_AOUTLN | 小信号由 ES8311 提供 |
| 8、5 脚 OUT+、OUT− | PA_OUTL+、PA_OUTL− 到 J19.1、J19.2 | 哪两端驱动扬声器 |

**功放使能了，喇叭为什么仍然没声？** 先在纸上分开列出供电、使能、数字样本与时钟、模拟输入、输出负载。I²C 地址有应答，只能说明控制总线上有器件响应。功放实际有效电平要查规格和板级配置，单看 CTRL 字样无法确定。

### 练习 5，找出声音在哪一颗芯片里改变形态

| 信号方向 | 只写关键节点 | 追线方法 |
|---|---|---|
| 采集 | 模拟麦克风 U23 / U31 → ES7210 U28 → ESP32-S3 | 从 U28.11 的 SDOUT1/TDMOUT 经 R111、ES7210_SDOUT、第 2 页 R373 到 GPIO10 |
| 播放 | ESP32-S3 → ES8311 U11 → NS4150 U13 → 喇叭 | 从 GPIO8 经 R300 到 Codec_I2S0_DSDIN、U11.9，再从 U11 的 OUTP、OUTN 转到模拟电路 |
| 配置 | 主控与音频芯片共享控制总线 | 第 2 页 R291 和 R287，对应 SDA 为 GPIO17，SCL 为 GPIO18 |
| 同步 | MCLK、SCLK、LRCK | 在第 2 页沿实心圆点与已装 0 Ω 电阻找 GPIO16、9、45。注意 R281、R302 标 NC |

**站在芯片这一端判断方向。** ES8311 的 DIN 是它接收，所以主控发送。ES7210 的 SDOUT 是它发出，所以主控接收。再打开乐鑫开源 [BSP 引脚定义](https://github.com/espressif/esp-bsp/blob/master/bsp/esp32_s3_korvo_2/include/bsp/esp32_s3_korvo_2.h)和[音频初始化](https://github.com/espressif/esp-bsp/blob/master/bsp/esp32_s3_korvo_2/src/bsp_audio.c)，只核对方向和脚号。代码版本可能变化，始终以对应硬件修订版为准。

## 四、第三天，在陌生板上独立完成一张表 <a id="checklist"></a>

先做[练习册第 9 页的六按键题](../assets/esp32-s3-hardware/schematic-workbook.pdf#page=9)。从 Korvo-2 原理图第 6 页的 BT_ARRAY_ADC 追到原理图第 2 页，找出共用的 GPIO、上拉电阻和每个键接入的下拉电阻。用分压公式算 PLAY 和 VOL+ 的标称电压，核对图上的答案。

然后拿自己的载板原理图，**合上答案，填完下面这张表**。没找到的地方保留问号，不用教学板的引脚号补空。

| 功能 | 起点和脚号 | 网名、沿途器件、是否装配 | 终点和脚号 | 默认状态或方向 | 还要查什么 |
|---|---|---|---|---|---|
| 主控供电 | | | | | |
| 复位与 BOOT | | | | | |
| USB 或串口 | | | | | |
| I²C 配置 | | | | | |
| 麦克风采集 | | | | | |
| 播放数据和时钟 | | | | | |
| 功放使能与喇叭 | | | | | |

**怎样判断自己读懂了？** 任选一个没声音、按键无效或不启动的现象，能指出哪几颗器件参与、最先检查哪一段、看到什么证据后才检查下一段。到这一步，就具备了独立阅读常见 ESP32-S3 载板原理图的基础。射频匹配、PCB 阻抗、电源完整性和功放布板留到实际设计时再学。

补充图例可看 [SparkFun 的原理图读法](https://learn.sparkfun.com/tutorials/how-to-read-a-schematic/reading-schematics)。文中数值来自电路标称值或纸面计算，未进行实物测量。

**继续练习**　[从上电到录音](esp-idf-minimum.html) · [音频播放与无声排查](esp32-audio-playback.html#sheet) · [双麦声源定位实验](../models/esp32-sound-localization.html#lab)
