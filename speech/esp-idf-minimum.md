# ESP-IDF 最小知识集｜沿着一帧声音读懂 ESP32-S3

[收听第 08 期](../audio/index.html#espidf) · [学习路线](../models/ai-dsp-algorithms-roadmap.html) · [复习启动流程](freertos-esp32s3-boot.html)

以 ESP-IDF v5.5.1、ESP32-S3 和标准 I2S 接收为例。目标是能独立修改一个语音工程，并用两处录音或计数器定位第一次异常。以下为教学案例和预期值，未在实体板上测量。

## 第一遍阅读只回答六个问题

| 问题 | 打开哪里 | 动手验证 |
| --- | --- | --- |
| 烧进去的是什么？ | 根目录 CMakeLists.txt、sdkconfig、分区表、dependencies.lock | 改启动日志，核对目标、版本和串口输出 |
| 谁先运行？ | ROM → 二级引导 → 应用初始化 → 主任务 → app_main | 找出入口返回后仍存活的任务，排查指向局部变量的指针 |
| 代码为什么能被链接？ | 组件 CMakeLists.txt 的 idf_component_register、Kconfig、idf_component.yml | 区分源文件、公开头文件、REQUIRES 和 PRIV_REQUIRES |
| 哪根线在传什么？ | 原理图、板级引脚表、编解码器初始化 | GPIO 控制使能，I2C 配寄存器，I2S 传样本 |
| 谁拥有这帧数据？ | DMA 缓冲、采集任务、FreeRTOS 队列、空闲块池 | 队列传指针只复制地址。逐一检查正常、超时和断线分支如何归还 |
| 哪一步先慢了？ | 采集、前端、切句、发送和服务端日志 | 按会话号和帧序号匹配，查看最老帧年龄、丢帧数、队列峰值 |

## 从能改一行到能追一次调用

在已经加载对应版本 ESP-IDF 环境的终端，进入工程根目录。已有工程先核对 sdkconfig 中的 CONFIG_IDF_TARGET。仅在新的示例副本中按需运行 `idf.py set-target esp32s3`，该操作会重建配置。以下是上板时的操作示例，串口让工具自动查找，多板时用 -p 指定。

```bash
idf.py --version
idf.py menuconfig
idf.py build
idf.py flash monitor
```

先找应用的 app_main 和任务创建点。再从录音任务向下找 `i2s_new_channel`、`i2s_channel_init_std_mode`、`i2s_channel_enable` 和 `i2s_channel_read`。旧版驱动、TDM 和板级封装的名称可能不同。先跟项目实际使用的接口。

- [主任务源码](https://github.com/espressif/esp-idf/blob/v5.5.1/components/freertos/app_startup.c)中查 app_main，观察返回后的处理。
- [I2S 驱动源码](https://github.com/espressif/esp-idf/blob/v5.5.1/components/esp_driver_i2s/i2s_common.c)中查 i2s_channel_read。标出等待 DMA 缓冲地址、复制数据、返回实际字节数的位置。记录错误码和 bytes_read，勿把申请长度直接记为成功长度。
- [标准模式实现](https://github.com/espressif/esp-idf/blob/v5.5.1/components/esp_driver_i2s/i2s_std.c)中追时钟与时隙配置。需要解释寄存器行为时再往 HAL 和 LL 层走。

## 十秒录音的三种结果

1. **没有收到字节**。确认通道已启用，检查收发方向、引脚复用和时钟主从。主时钟 MCLK 是否必需由芯片决定。标准双时隙下，WS 或 LRCK 标识左右时隙，BCLK 为位时钟，采集端 DOUT 接主控 DIN。
2. **长度正确但全零**。检查供电、复位、静音、模拟输入路由和时隙选择。I2C 应答只证明地址阶段存在响应。只有在手册明确把 0x30 定义为含写位的地址字节时，七位地址才取 0x18。
3. **本地清楚但识别缺字**。依次保存原始采集、转换后 PCM、前端输出和最终发送片段。对照开头和结尾，检查是否漏发尾帧。原始 PCM 与带 WAV 文件头的音频按服务协议区分。

| 16 kHz 条件 | 每 20 ms | 每 10 秒 |
| --- | ---: | ---: |
| 两个 32 位时隙都被完整保留 | 2,560 B | 1,280,000 B |
| 提取单声道 16 位 PCM | 640 B | 320,000 B |

标准双时隙的 BCLK 为 16,000 × 2 × 32 = 1,024,000 Hz。时隙宽度和有效位数可能不同。若驱动已重新打包，按实际内存布局计算。20 ms 是本例的业务帧长，声学前端的输入块大小应查询所用接口。

## 三个实验和通过条件

1. 关闭网络与算法，安静两秒，说“帮我把明天早上七点的闹钟取消”，留尾部静音。保存十秒数据。回放速度正确，首尾完整，电平随说话变化。
2. 对同一段录音启用语音活动检测，分别在句中停顿 300 和 900 ms。记录实际切点与尾帧，结合配置判断。测试回声消除时另存同步的扬声器播放参考和麦克风输入。
3. 将同一段 PCM 按每 20 ms 一帧送入队列，测试中暂停发送 500 ms。理论新增 25 帧，净占 16,000 B。空队列容量 10 帧只够 200 ms。记录丢弃或取消策略、恢复后的积压时间和内存块归还数。恢复到每秒 50 帧仅能维持积压，持续每秒 75 帧才可在理想条件下约一秒清掉 25 帧。

反复连接与断开后，在同一空闲状态下用相同能力掩码对比 `heap_caps_get_free_size` 和 `heap_caps_get_largest_free_block`，再看任务栈余量。PSRAM 总空闲量无法单独说明 DMA 分配能否成功。

## 官方资料

[启动](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-guides/startup.html) · [构建与组件](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-guides/build-system.html) · [FreeRTOS](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/system/freertos_idf.html) · [内存](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/system/mem_alloc.html) · [I2C](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/peripherals/i2c.html) · [I2S](https://docs.espressif.com/projects/esp-idf/en/v5.5.1/esp32s3/api-reference/peripherals/i2s.html)
