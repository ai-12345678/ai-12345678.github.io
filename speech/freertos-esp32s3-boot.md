# 从通电到开口，谁启动了 FreeRTOS？

[收听第 02 期](../audio/index.html#freertos) · [下载 MP3](../audio/freertos.mp3) · [逐字稿](../audio/freertos.txt) · 2026 年 12 月 26 日

按下小鸭子玩具的电源键，几秒后，它说了一声“早上好”。你往工程里写了一个播放声音的函数，却从来没有写过“通电后请执行我的函数”。这中间谁接了手？

**芯片上电，先执行出厂自带的代码。引导程序找到应用固件，固件里的启动代码准备运行环境、创建主任务并启动 FreeRTOS。主任务获得运行机会后，才调用你写的 `app_main()`。**

以下按 ESP32-S3、ESP-IDF v5.5.1、普通上电并从 Flash 正常启动来讲。深睡唤醒、下载模式和别的芯片可能走不同路线。

## 一、跟着第一条指令走

| 开机走到哪一步 | 此时谁在工作 | 做完后交给谁 |
| --- | --- | --- |
| ① 电压稳定，解除复位 | 复位电路和处理器硬件 | 主核运行芯片 ROM 里的起始代码 |
| ② 选择启动方式 | 芯片出厂自带的一级引导程序 | 正常开机时，加载并跳到二级引导程序 |
| ③ 选择固件 | Flash 中的二级引导程序 | 读取分区表，检查并加载选中的应用，跳到应用镜像入口 |
| ④ 准备运行环境 | 应用固件中的 ESP-IDF 启动代码 | 准备内存和系统组件，创建主任务，启动 FreeRTOS 调度器 |
| ⑤ 安排任务运行 | FreeRTOS 调度器 | 主任务被选中，完成最后几项初始化 |
| ⑥ 执行你的代码 | 主任务里的 `app_main()` | 按你的安排初始化音频设备、创建播放与按键任务 |

最重要的一点是第 ③ 步与第 ⑥ 步之间的距离。**进入应用固件时，应用已经开始执行。到了 `app_main()`，才轮到你定义的这个函数。** 两个入口之间的工作，编译时已经和应用链接到一起。

## 二、芯片从未烧过程序，怎么知道往哪走？

电源刚接通，电压还在变化。板上的电路先让芯片保持复位。等供电稳定，ESP32-S3 的使能引脚 `CHIP_PU` 拉高，芯片开始工作。

CPU 里有个记录指令位置的寄存器，叫程序计数器。复位时，硬件规定了从哪里开始取指令。这个起点叫**复位向量**。ESP32-S3 的复位向量代码固化在片内 ROM，出厂就有。即便外部闪存里一行应用代码都没有，CPU 仍有第一条指令可执行。

在常见开发板上，按住 BOOT 键再复位，能影响芯片在复位时采样到的启动引脚状态。于是 ROM 可以进入下载模式，等待电脑发送固件。正常开机时，它会去 Flash 读取二级引导程序，把它放到 RAM，再跳到镜像头给出的入口地址。

“跳转”就是改变处理器接下来取指令的位置。芯片没有在源代码里搜索函数名，烧进去的机器码以及镜像头里的入口地址已经安排好了这一步。

## 三、为什么需要两级引导？

出厂烧进 ROM 的那一小段程序很难改变。产品以后可能要扩大程序容量、调整分区，或支持无线升级。把这类选择交给 Flash 里的二级引导程序，产品设计就能灵活得多。

举个例子。小鸭子原来只会打招呼，新版本还能讲故事。设备可以把新固件下载到另一个应用分区，暂时保留旧版本。下次开机时，二级引导程序读分区表找到两份应用，再依据 OTA 选择信息判断优先尝试哪份。只有配置了相应的升级、验证和回滚策略，失败后才会按预定策略处理。

| ESP32-S3 的常见 Flash 偏移 | 里面是什么 | 记忆要点 |
| --- | --- | --- |
| `0x0` | 二级引导程序 | 此处是 Flash 文件布局的起点，CPU 复位时先执行片内 ROM |
| `0x8000` | 默认位置的分区表 | 告诉引导程序各分区在哪里、占多大，位置可配置 |
| `0x10000` | 常见默认单应用布局的工厂应用分区 | 具体地址以当前工程的分区表为准，不能当作所有板子的固定地址 |

应用也不必整份搬进 RAM。装载到 IRAM、DRAM 的部分会被复制。另一些代码和只读数据可以借助地址映射及缓存直接从 Flash 访问。引导程序按镜像信息准备好各段，完成检查，再跳到应用入口。

## 四、谁真正调用了 app_main？

可以在乐鑫源码里从上往下找，也可以从最后一行调用往前追。

1. [二级引导程序](https://github.com/espressif/esp-idf/blob/v5.5.1/components/bootloader/subproject/main/bootloader_start.c#L24-L65)选择、加载应用镜像。
2. [应用入口 call_start_cpu0](https://github.com/espressif/esp-idf/blob/v5.5.1/components/esp_system/port/cpu_start.c#L881-L930)开始准备 C 运行环境。比如普通的未显式赋值的静态变量 `static int stories;` 初始应为 0，启动代码会[清零相应的 BSS 内存](https://github.com/espressif/esp-idf/blob/v5.5.1/components/esp_system/port/cpu_start.c#L414-L425)。常见双核配置还要启动另一个核。
3. [系统初始化](https://github.com/espressif/esp-idf/blob/v5.5.1/components/esp_system/startup.c#L194-L224)准备好堆、系统服务等，随后调用 `esp_startup_start_app()`。
4. [FreeRTOS 启动代码](https://github.com/espressif/esp-idf/blob/v5.5.1/components/freertos/app_startup.c#L83-L100)先用 `xTaskCreatePinnedToCore` 创建主任务，再调用 `vTaskStartScheduler()`。创建任务时先交代好要执行哪个函数，并为它准备自己的栈。调度器开始工作后，合适的就绪任务才有机会获得处理器。
5. [主任务 main_task](https://github.com/espressif/esp-idf/blob/v5.5.1/components/freertos/app_startup.c#L202-L211)直接调用 `app_main();`。这里就是普通的 C 函数调用。若它返回，主任务执行 `vTaskDelete(NULL)` 删除自己。

读源码时，如果发现两处都叫 `call_start_cpu0`，先看文件在哪里。二级引导程序和应用属于分别构建的镜像，可以各有一个同名的入口。

## 五、主任务结束了，小鸭子怎么还会唱歌？

假设你在 `app_main()` 里初始化音频设备，创建了按键任务和播放任务。它们各有自己的栈和运行状态。创建成功后，新任务可能很快就开始运行，甚至赶在 `app_main()` 返回之前。

| 玩具发生的事 | 任务发生的事 |
| --- | --- |
| 没人按按钮 | 按键任务可以阻塞等待通知，等待时不占用 CPU 做无用循环 |
| 正在播放问候语 | 播放任务分批提供音频数据，也可以在等待空闲缓冲区时阻塞 |
| 按键事件发来通知 | 等待的任务恢复就绪。调度器结合优先级和可用核心，决定何时执行它 |
| `app_main()` 已返回 | 主任务删除自己，独立创建的任务仍可继续运行 |

注意，其他任务如果要长期使用一份配置，就要保证那份数据一直有效。把 `app_main()` 的局部变量地址交给长期任务，函数返回后就可能出错。

在不少直接使用 FreeRTOS 内核的工程里，你会亲自在 `main()` 中先创建任务，再启动调度器。**ESP-IDF 已经做完这一步，进入 `app_main()` 时不要再次调用 `vTaskStartScheduler()`。** 普通的 FreeRTOS 任务函数也不能照搬这个返回方式。它应持续执行、阻塞等待，或按设计调用任务删除接口。

## 六、用串口找到交接的那一行

在 ESP-IDF 的 C 语言示例工程中，可以把下面这段作为主源文件的最小示例。它只打印一句话，不需要接音频芯片。

```c
#include <stdio.h>

void app_main(void)
{
    puts("小鸭子醒了");
}
```

串口打开、日志级别包含 INFO 时，按复位键。下面是依据 v5.5.1 源码整理的预期顺序，省略时间和穿插的其他日志。这里没有连接实体开发板。

```text
main_task: Calling app_main()
小鸭子醒了
main_task: Returned from app_main()
```

如果你让 `app_main()` 自己一直循环处理业务，最后那行通常不会出现。看到它也不用担心，说明入口函数正常返回。要判断程序是否仍在工作，就去看单独创建的任务有没有继续响应按键。

## 继续查证

- [乐鑫 ESP32-S3 硬件设计指南，电源与复位时序](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html#chip-power-up-and-reset-timing)
- [ESP-IDF v5.5.1 应用程序启动流程](https://docs.espressif.com/projects/esp-idf/zh_CN/v5.5.1/esp32s3/api-guides/startup.html)
- [ESP-IDF v5.5.1 分区表与默认布局](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-guides/partition-tables.html)
- [ESP-IDF FreeRTOS 调度器与多核任务优先级](https://docs.espressif.com/projects/esp-idf/zh_CN/v5.5.1/esp32s3/api-reference/system/freertos_idf.html)
- [FreeRTOS 内核的 vTaskStartScheduler 示例](https://www.freertos.org/Documentation/02-Kernel/04-API-references/04-RTOS-kernel-control/03-vTaskStartScheduler)
