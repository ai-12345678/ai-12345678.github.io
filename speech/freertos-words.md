# FreeRTOS 最小知识集｜按下停止键，故事怎么还在播？

[收听第 10 期，点选任一段](../audio/index.html#rtoswords) · [第 09 期 ESP-IDF 术语听读](esp-idf-words.html) · [第 02 期启动流程](freertos-esp32s3-boot.html)

第 10 期 · 37 分 04 秒 · 12 章 · 65 组术语。时间对应完整 MP3，精确到最近一秒。网页按段朗读，点击对应段落即可起听。

小鸭子刚上电，第一句亮灯代码之前，谁在干活？故事讲到一半按下停止键，处理器已经响应了，为什么喇叭还能多说半个字？顺着这两个问题，听清软件把工作交给谁，硬件手里还剩下什么。

## 先弄清三次交接

本期采用 ESP32-S3、ESP-IDF v5.5.1 的标准双核启动流程，讨论正常上电。深睡唤醒、自定义引导程序和其他芯片可能不同。

| 谁交给谁 | 靠什么交接 | 看哪里 |
| --- | --- | --- |
| 电脑给芯片烧录 | 走串口下载时，主机发命令，芯片回应，使用 SLIP 规则分帧 | 开发板进入下载模式时查看串口交互 |
| ROM 里的第一级引导到第二级，再到应用 | 从闪存读取字节。按分区和升级记录选应用，检查镜像，装载或映射各段，转到入口地址 | 应用镜像头的 `entry_addr`，通常指向应用的 `call_start_cpu0` |
| 应用启动代码到调度器，再到用户函数 | 应用与内核代码已链接进同一个镜像。由框架创建主任务、启动调度器，再由主任务调用 `app_main()` | `esp_startup_start_app()`、`vTaskStartScheduler()`、`main_task()` |

普通启动不需要引导程序通过串口向 FreeRTOS 发送“接管”指令。程序在约定的位置找到入口，随后处理器执行启动代码。看到日志 `Calling app_main()` 时，调度器已经在运行。看到 `Returned from app_main()`，只表示该函数返回，已经创建的其他任务可以继续工作。

## 按声音找术语

大写音节提示重音，斜线内是音标，空格分开的单字母可以逐个念。普通单词直接解释本义。缩写、合成词和函数名分别按各自的构成讲解。

### 01　复位后谁先醒 · 00:00

第一个装载程序由谁装进去？先有芯片出厂就带着的代码，才有后来能更新的固件。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 00:00 | **Bootloader** · Boot · Loader | Boot 启动，Loader 装载程序 | 引导程序。先让芯片里已有的一小段代码，带起下一段更完整的程序。 |
| 00:32 | **Reset** · re-SET | Re- 重新，Set 设置 | 复位。芯片从规定的入口重新执行，已写入闪存的程序通常仍在。 |
| 01:05 | **ROM** · R O M | Read 读，Only 只，Memory 存储器 | 只读存储器。里面的第一级引导代码解决了“谁来装第一个程序”的问题。 |
| 01:36 | **Boot Mode** · Boot · Mode | Boot 启动，Mode 模式 | 启动模式。冷启动时采样特定引脚，决定去闪存启动还是等电脑下载。 |
| 02:03 | **Flash** · /flæʃ/ | Flash memory，闪存 | 断电也保留内容。ESP32-S3 常规布局把第二级引导放在闪存偏移 `0x0`。读取可用 SPI，SPI 负责传输字节。 |
| 02:30 | **SLIP** · /slɪp/ | Serial 串行，Line 线路，Internet 网际，Protocol 协议 | 串行线路网际协议。乐鑫串口下载借用它的分帧规则，包边界和特殊字节有专门表示方法。 |

### 02　固件放哪，从哪儿跑 · 03:38

分区起点好比剧场地址，入口地址好比演员从哪儿登台。两者解决不同问题。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 03:38 | **Partition Table** · par-TI-tion · TA-ble | Partition 分区，Table 表 | 分区表。记录每个区域的用途、偏移和大小，像目录。默认偏移为 `0x8000`，可配置。 |
| 04:07 | **OTA** · O T A | Over 经由，The 定冠词，Air 空中 | 无线升级。可用两块应用分区轮换，边跑旧版边写新版。 |
| 04:36 | **OTA Data** · O T A · Data | Over-the-Air Data，升级相关数据 | 常称 `otadata`。存放启动选择等记录，与分区表配合。启用回滚时需要应用自检和确认。 |
| 05:05 | **Image** · /ˈɪmɪdʒ/ | Firmware Image，固件镜像 | 把可装载的各段和说明打包。普通 IDF 工程把用到的内核和应用代码一起链接。 |
| 05:36 | **Image Header** · Image · HEAD-er | Image 镜像，Header 头部 | 镜像头。有魔数、段数和入口地址。每段的目标地址、长度由各自的段头描述。 |
| 06:05 | **Entry Point** · EN-try · Point | Entry 进入，Point 位置 | 入口地址。分区起点让引导程序找到包，`entry_addr` 告诉处理器从哪儿执行。 |

### 03　谁调用了主函数 · 06:37

在其他移植工程里可能要自己启动调度器。用常规 ESP-IDF 工程时，进了 `app_main` 就不用再调一次启动函数。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 06:37 | **Startup** · START-up | Start 开始，Up 使运行起来 | 启动代码。应用里的 `call_start_cpu0` 先建立运行环境，业务逻辑稍后才执行。 |
| 07:16 | **FreeRTOS** · Free · R T O S | Free + Real-Time Operating System。Free 自由，Real-Time 实时，Operating 运行与管理，System 系统 | 开源实时操作系统。任务何时运行、如何等待、怎样互相通知，都有对应机制。 |
| 07:50 | **Real Time** · Real · Time | Real 实际的，Time 时间 | 实时。比如在录音缓冲被覆盖前处理完。是否能赶上，仍要看负载、阻塞和延迟。 |
| 08:17 | **Kernel** · /ˈkɝːnəl/ | Kernel 果仁、核心 | 内核。协调任务和等待。听到“晚安”要做什么，由应用决定。 |
| 08:43 | **Port** · /pɔːrt/ | Port 移植，名词也指移植层 | 将内核接到具体处理器上。为任务构造初始现场，按架构要求保存和恢复寄存器。 |
| 09:09 | **Main Task** · Main · Task | Main 主要的，Task 任务 | 主任务。框架先创建它，再启动调度器。主任务获得运行机会后调用应用入口。 |
| 09:49 | **app_main** · App · Main | App 是 Application 应用的简称，Main 主要入口 | 用户编写的函数。它可以返回，随后主任务删除自身。其他任务仍能运行。 |

### 04　任务被打断，怎么接着干 · 11:08

任务第一次运行，哪来的旧现场？移植层预先在栈里安排好起点和参数，第一次调度也能用恢复现场的方式进入任务。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 11:08 | **Task** · /tæsk/ | Task 一项工作 | 任务。一条可以独立调度的执行流程。例如一条负责播放，一条等按键。 |
| 11:37 | **Thread** · /θred/ | Thread 线 | 线程。可把任务理解成一条独立的执行线。任务通常共享全局数据，访问时要协调。 |
| 12:02 | **Stack** · /stæk/ | Stack 一摞 | 栈。像叠盘子，最后放上去的最先取。每个任务各有自己的调用现场和局部存储。 |
| 12:28 | **Heap** · /hiːp/ | Heap 一堆 | 堆。运行时按需申请。任务之间传缓冲区，要约好它能用到什么时候、谁负责回收。 |
| 12:56 | **TCB** · T C B | Task 任务，Control 管理，Block 块 | 任务控制块。内核用它跟踪任务优先级、栈位置等信息。 |
| 13:24 | **Task Handle** · Task · HAN-dle | Task 任务，Handle 把手 | 任务句柄。通过它通知指定任务。任务删除后旧句柄失效。 |
| 13:50 | **Context Switch** · CON-text · Switch | Context 上下文，Switch 切换 | 上下文切换。保存处理器的现场，再恢复另一份。播放器还需单独记录故事进度。 |

### 05　优先级最高，为啥还在等 · 15:07

在同一个核上，优先级最高的录音任务正在等数据。播放和灯光都就绪，播放优先级更高。此时播放先跑。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 15:07 | **Scheduler** · 美音 SCHED-u-ler | Schedule 安排，-er 执行者 | 调度器。在该核心允许执行的就绪任务里选择优先级最高的候选。 |
| 15:36 | **Ready / Running** · RED-y · RUN-ning | Ready 准备好，Running 正在跑 | 就绪表示能被选中，运行表示此刻已占用一个核心。在同一时刻一个核只跑一个任务。 |
| 16:01 | **Blocked** · /blɑːkt/ | Block 挡住，Blocked 正在等待 | 阻塞。等音频、等资源或等时间，等待期间不占用核心反复查询。 |
| 16:25 | **Suspended** · sus-PEND-ed · re-SUME | Suspend 暂停，Resume 恢复 | 显式挂起后需要被恢复，单靠时间流逝不会重新运行。 |
| 16:48 | **Priority** · pri-OR-i-ty | Prior 在前，Priority 优先权 | 优先级。可运行任务中数值大的优先。它不表示固定的算力百分比。 |
| 17:15 | **Preemption** · pre-EMP-tion | Preempt 抢先取得 | 抢占。高优先级任务就绪后可提前换人，不必总等到下一拍。 |
| 17:38 | **SMP** · S M P | Symmetric 对称，Multi 多，Processing 处理 | 对称多处理。绑核会限制候选范围。两个任务都绑核零，核一空着也不能直接接手。 |

### 06　一拍到底有多长 · 18:10

同样是等 50 拍，每秒 100 拍时约为 500 毫秒，每秒 1000 拍时约为 50 毫秒。实际唤醒还受节拍相位和调度影响。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 18:10 | **Tick** · /tɪk/ | Tick 滴答一声 | 系统节拍。每秒 100 拍时一拍 10 毫秒，每秒 1000 拍时一拍 1 毫秒。以工程配置为准。 |
| 18:36 | **Time Slice** · Time · Slice | Time 时间，Slice 片 | 时间片。让同优先级就绪任务轮换，双核下还要考虑亲和性。 |
| 19:03 | **Delay** · de-LAY · un-TIL | Delay 延迟，Until 直到 | 相对等待和按计划时刻唤醒。周期灯效可用 `xTaskDelayUntil`，避免把每次计算耗时都累积进去。 |
| 19:31 | **Software Timer** · SOFT-ware · TI-mer | Software 软件，Timer 定时器。Callback 回调 | 软件定时器。多个回调共用服务任务。回调快速发通知，把下载交给工作任务。 |
| 20:20 | **Idle Task** · I-dle · Task | Idle 空闲，Task 任务 | 空闲任务。也负责回收自行删除任务的部分内核资源，例如动态分配的任务栈。 |
| 20:44 | **Watchdog** · WATCH-dog | Watch 看守，Dog 狗 | 看门狗。若受监控的空闲任务长期跑不到，可能触发任务看门狗超时。 |

### 07　队列里装声音还是地址 · 21:14

队列里放了四次同一地址，等接收者读取时内存已被覆盖，就可能四次都听到最后一包。可以用空闲队列和待播队列转交缓冲区的使用权。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 21:14 | **Queue** · /kjuː/，同字母 Q | Queue 排队的队伍 | 队列。把命令和参数一起交给播放任务，接收方能知道要调到几格。 |
| 21:40 | **FIFO** · F I F O，也读 FYE-foh | First In 先进入，First Out 先出来 | 先进先出。按队尾发送、队头接收时保持顺序。队首发送、覆盖等操作另有语义。 |
| 22:07 | **Buffer** · BUF-fer | Buffer 缓冲垫 | 缓冲区。16 kHz、16 位、单声道 PCM 每 20 毫秒 640 字节。4 包装 80 毫秒，共 2560 字节。 |
| 22:33 | **Pointer** · POINT-er | Point 指向，-er 指示者 | 指针。队列按固定项大小复制。传指针只复制地址，交出去的内容要保留到接收者用完。 |
| 23:25 | **Timeout** · TIME-out | Time 时间，Out 耗尽 | 超时。给等待设上限。队列满时要处理失败，持续过载时单纯扩容只会推迟积压。 |

### 08　信号量到底在数什么 · 23:54

门铃只提醒有人按过。要保留三次加音量，可用计数。要区分“加、减、加”的顺序，就传三条命令。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 23:54 | **Semaphore** · /ˈseməfɔːr/ | Semaphore 信号装置 | 信号量。把可以领走的信号或资源名额记成一个数，不能替代完整消息。 |
| 24:20 | **Give / Take** · /ɡɪv/ · /teɪk/ | Give 给，Take 拿 | 释放和获取。把信号量想成一只碗，成功放入一枚筹码，计数加一，成功取出则减一。 |
| 24:47 | **Binary Semaphore** · BI-na-ry · Semaphore | Binary 二值，Semaphore 信号量 | 二值信号量。只有 0 和 1。已有一枚时再次给出会失败，适合只关心有没有发生的事件。 |
| 25:11 | **Counting Semaphore** · COUNT-ing · Semaphore | Counting 计数，Semaphore 信号量 | 计数信号量。可记有限次数或空闲资源数。要知道具体哪块缓冲能用，可用空闲地址队列。 |

### 09　互斥锁为什么叫 Mutex · 26:02

锁更像换衣间的门闩。持有者负责打开它。拿着锁等网络，会把同样需要这把锁的任务也拖住。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 26:02 | **Mutex** · /ˈmjuːteks/ | Mutual 彼此，Exclusion 排除 | 互斥锁。名字取自 Mutual Exclusion。所有访问者遵守同一把锁，轮流改音频芯片配置。 |
| 26:31 | **Owner** · OWN-er | Own 拥有，-er 表示人 | 持有者。拿锁的任务负责归还。互斥锁不在中断服务程序里获取或释放。 |
| 26:58 | **Race Condition** · Race · con-DI-tion | Race 赛跑，Condition 条件 | 竞态条件。两个任务都读到 5，又都写回 6。保护完整的读、改、写过程，或交给一个任务串行处理。 |
| 27:29 | **Priority Inversion** · Priority · in-VER-sion | Priority 优先级，Inversion 颠倒 | 优先级反转。高优先级任务等锁，中优先级任务抢占了原本能释放锁的低优先级任务。 |
| 28:00 | **Priority Inheritance** · Priority · in-HER-i-tance | Priority 优先级，Inheritance 继承 | 优先级继承。内核临时提高持锁任务的优先级，缓解反转。不能保证锁一定很快释放。 |
| 28:29 | **Deadlock** · DEAD-lock | Dead 死，Lock 锁 | 死锁。甲乙各持一把锁、互等另一把。统一拿锁顺序可以避免这种环路。 |

### 10　按键怎么打断处理器 · 28:56

中断先记录变化，任务接手消抖和业务逻辑。处理器响应中断时，之前提交的音频可能还在播放。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 28:56 | **Interrupt / Polling** · 名词 IN-ter-rupt，动词 inter-RUPT，轮询读 POLL-ing | Interrupt 打断，Polling 轮询 | 中断。由硬件请求处理，轮询则是程序主动去查。中断响应和喇叭停声是不同的时间点。 |
| 29:27 | **IRQ** · I R Q | Interrupt 中断，Request 请求 | 中断请求。硬件发出请求，还需满足中断使能、屏蔽和优先级等条件。 |
| 29:58 | **ISR** · I S R | Interrupt 中断，Service 服务，Routine 例程 | 中断服务程序。快速处理必要的硬件状态并通知任务。避免在里面联网、等待或拿互斥锁。 |
| 30:28 | **FromISR** · From · I S R | From 来自，ISR 中断服务程序 | 可从允许的中断上下文调用的接口后缀。例如 `xQueueSendFromISR`，不阻塞，队列满时检查返回值。 |
| 30:54 | **Yield** · /jiːld/ | Yield 让出 | 让出执行机会。按移植层约定请求重新调度，便于刚被唤醒的高优先级任务及时接手。 |
| 31:17 | **Debounce** · de-BOUNCE | De- 去掉，Bounce 弹跳 | 消抖。触点弹跳可制造多个边沿，任务稍后确认电平是否稳定。延迟按实测选取。 |
| 31:46 | **Critical Section** · CRIT-i-cal · SEC-tion | Critical 关键，Section 一段 | 临界区。多核共享数据要使用匹配的保护机制与同一把自旋锁。只关闭本核中断不够。 |

### 11　叫醒一个人，还是等齐条件 · 32:16

只叫醒播放任务，可以用任务通知。等网络和麦克风两项都就绪，可用事件组。若要保留每条命令的参数和顺序，则用队列。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 32:16 | **Task Notification** · Task · no-ti-fi-CA-tion | Task 任务，Notification 通知 | 任务通知。已知接收任务时可直接发信号、置位或计数。是否合并取决于通知方式。 |
| 33:05 | **Event Group** · e-VENT · Group | Event 事件，Group 组 | 事件组。像一排指示灯，支持等待指定条件中的任意一个或全部。 |
| 33:33 | **Event Bit** · e-VENT · Bit | Event 事件，Bit 二进制位 | 事件位。网络断开要清掉就绪位。单个位不会记录次数或先后顺序。 |

### 12　停止键按下，故事还在播 · 34:25

按键已被处理，喇叭却没静下来。先查已经交给外设多少声音，再决定需不需要改调度。

| 时间 | 写法与读音 | 英文全称或拆词 | 通俗叫法与玩具里的用法 |
| --- | --- | --- | --- |
| 34:25 | **DMA** · D M A | Direct 直接，Memory 内存，Access 访问 | 直接内存访问。外设按配置搬运音频。停止供给新数据后，已经排队的采样还可能继续播放。 |

## 只做一次停播实验，怎样分清慢在哪儿

让玩具播放连续语音，按一次停止键。建议把调试引脚的脉冲和扬声器附近的麦克风波形放进同一条时间轴。中断中只记时或做很短的标记，稍后再输出日志。软件日志只能证明代码跑到了哪一步，实际静音需用声学记录或合适的电气测量确认。

| 时间点 | 看到或听到什么 | 这一段偏长时查什么 |
| --- | --- | --- |
| T0 | 按键引脚出现有效边沿 | 记录起点和触点抖动 |
| T1 | 按键任务确认按下 | T1 减 T0，查中断响应、任务唤醒和消抖 |
| T2 | 播放任务开始处理停止请求 | T2 减 T1，查控制命令排队、等待锁、任务优先级及绑核 |
| T3 | 扬声器实际安静 | T3 减 T2，查软件缓冲、DMA、编解码器及淡出策略 |

**估算例子**　16 kHz、16 位、单声道、紧密排列的 PCM，每秒 32,000 字节。每包 20 毫秒，共 640 字节。假定还剩 4 个完整包未播出，又选择自然播完，余音约 80 毫秒。已分配 4 个缓冲区不代表此刻 4 个全满。I²S 若使用双时隙或更宽的槽，传输字节数还会不同。这些数用于说明算法，并非某块板子的实测延迟。

故事正常结束时，可以让尾音播完。孩子按停止键时，可给控制消息独立的处理机会，停止送新数据，再按驱动能力处理余音和旧缓冲，必要时做短淡出。用同样的按键动作对比改动前后的三个时间差，才知道延迟降在哪一段。

## 对照源码时，从这几处看

以下源码链接固定在 ESP-IDF v5.5.1。引导程序和应用的两个镜像中，启动函数都可能叫 `call_start_cpu0`，请结合文件路径区分。

1. [ESP32-S3 启动模式](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/advanced-topics/boot-mode-selection.html)与[串口下载协议](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/advanced-topics/serial-protocol.html)说明了下载模式、命令响应和 SLIP 分帧。
2. [引导程序](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-guides/bootloader.html)、[分区表](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-guides/partition-tables.html)与[升级和回滚](https://github.com/espressif/esp-idf/blob/v5.5.1/docs/en/api-reference/system/ota.rst)解释了启动选择。对照[第二级引导的入口](https://github.com/espressif/esp-idf/blob/v5.5.1/components/bootloader/subproject/main/bootloader_start.c#L24-L76)。
3. [镜像头和段头定义](https://github.com/espressif/esp-idf/blob/v5.5.1/components/bootloader_support/include/esp_app_format.h#L76-L120)与[跳转到镜像入口](https://github.com/espressif/esp-idf/blob/v5.5.1/components/bootloader_support/src/bootloader_utility.c#L1036-L1157)可对照阅读。
4. 从[应用入口](https://github.com/espressif/esp-idf/blob/v5.5.1/components/esp_system/port/cpu_start.c#L881-L937)到[系统层启动](https://github.com/espressif/esp-idf/blob/v5.5.1/components/esp_system/startup.c#L200)，再看[创建主任务和启动调度](https://github.com/espressif/esp-idf/blob/v5.5.1/components/freertos/app_startup.c#L64-L103)及[调用和返回](https://github.com/espressif/esp-idf/blob/v5.5.1/components/freertos/app_startup.c#L202-L210)。
5. [Xtensa 初始栈帧](https://github.com/espressif/esp-idf/blob/v5.5.1/components/freertos/FreeRTOS-Kernel/portable/xtensa/port.c#L282-L369)、[双核调度与临界区](https://github.com/espressif/esp-idf/blob/v5.5.1/docs/en/api-reference/system/freertos_idf.rst)、[看门狗](https://github.com/espressif/esp-idf/blob/v5.5.1/docs/en/api-reference/system/wdts.rst)可用于核对移植层和时序细节。
6. 内核接口可以分别查[任务与通知](https://github.com/espressif/esp-idf/blob/v5.5.1/components/freertos/FreeRTOS-Kernel/include/freertos/task.h)、[队列](https://github.com/espressif/esp-idf/blob/v5.5.1/components/freertos/FreeRTOS-Kernel/include/freertos/queue.h)、[信号量和互斥锁](https://github.com/espressif/esp-idf/blob/v5.5.1/components/freertos/FreeRTOS-Kernel/include/freertos/semphr.h)与[事件组](https://github.com/espressif/esp-idf/blob/v5.5.1/components/freertos/FreeRTOS-Kernel/include/freertos/event_groups.h)。
7. 涉及实际硬件时，对照[中断分配](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/system/intr_alloc.html)和[I²S 驱动的 DMA 与缓冲说明](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/peripherals/i2s.html)。
