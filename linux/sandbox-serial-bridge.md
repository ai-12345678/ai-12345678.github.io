# Sandbox 串口代理｜在 Mac 的 Linux 沙箱里烧录 ESP32-S3

开发板插在 Mac 上，`idf.py` 跑在 Linux 沙箱里。打开沙箱，找不到 `/dev/ttyUSB0`，却能读到 ESP32-S3 的芯片地址。这两个现象怎么会同时出现？

**Mac 负责打开物理串口，沙箱里的工具通过一个本地地址操作它。** 工具既能收发字节，也能请求 Mac 改波特率、切换复位信号。ESP32-S3 只需要原来的串口和下载电路，不用联网，也不用先刷一份代理固件。

本文以 Apple Silicon Mac、Sandbox 的 macOS 构建 `ebee7f3` 和 ESP-IDF 5.5.1 为例。第一次使用可以先看 [Mac 安装指南](mac-sandbox.html) 和 [Sandbox 下载页](../sandbox/)。

## 1. 先验证连接，不急着刷固件

### 在 Mac 上找对接口

如果板上有两个 USB 口，优先找标有 **UART** 或 **USB-UART** 的那个。UART 是 Universal Asynchronous Receiver/Transmitter，中文叫通用异步收发器。常见开发板用 CP210x、CH34x 或 FTDI 等芯片在 USB 和 UART 之间转换。

乐鑫的 esptool 在使用远程串口地址时，不支持 ESP32-S3 的原生 USB-OTG 和 USB Serial/JTAG 接口。即使 Mac 能识别这两个接口，也应先核对自己接的是哪一个。

插板前后，在 Mac 终端各执行一次下面的命令。对比新出现的设备名，能避免把另一个串口当成目标板。

```bash
ls -1 /dev/cu.*
```

假设已有一个名为 `./esp32` 的项目，项目网络允许访问宿主机。只有一个 USB 串口时，执行下面的命令。

```bash
sandbox ./esp32 --device
```

如果有多个串口，改用下面这条命令。将示例路径换成刚才确认的设备名。自动选择只统计 USB 串口数量，无法判断哪块板是 ESP32。

```bash
sandbox ./esp32 --device=/dev/cu.usbserial-123
```

> **只给可信项目启用设备桥。** 项目内的其他进程也能访问已授权的设备。指定串口后，当前版本仍会同时启用 Android ADB 桥接。测试时可以拔掉无关的调试设备。

### 在沙箱里读一次芯片地址

在新开的沙箱终端中执行。以下命令假设已加载 ESP-IDF 的 Python 环境。若 SDK 安装在 `/opt/esp/idf`，可先执行 `source /opt/esp/idf/export.sh`。

```bash
printf 'ESPPORT=%s\nESPTOOL_PORT=%s\n' "$ESPPORT" "$ESPTOOL_PORT"
python -m esptool version
```

前两个变量分别供 `idf.py` 和 `esptool` 使用。预期它们指向同一个地址，例如下方所示。端口由沙箱动态分配，脚本里直接引用变量即可。

```text
ESPPORT=rfc2217://127.0.0.1:38567
ESPTOOL_PORT=rfc2217://127.0.0.1:38567
```

**看到地址，只能说明当前终端拿到了代理地址。** 即使没有插开发板，`--device` 也允许先启动项目。等客户端真正连接时，Mac 才会尝试打开串口。

确认板上没有正在进行的录音或写卡任务。下面的命令不改写 Flash，但可能复位芯片并打断正在运行的程序。使用 esptool 4.x 时执行以下命令。

```bash
python -m esptool --chip esp32s3 --port "$ESPPORT" read_mac
```

esptool 5.x 把最后的子命令改成 `read-mac`。能读出芯片的 MAC 地址，说明工具已经和芯片完成了双向通信。这里的 MAC 地址属于 ESP32-S3，与苹果电脑的网卡无关。

### 看日志或烧录

只想看原固件的串口输出，可以直接打开终端。将 `115200` 换成固件实际配置的日志波特率。按 `Ctrl+]` 退出。

```bash
python -m serial.tools.miniterm "$ESPPORT" 115200
```

需要换固件时，先退出所有串口监视器，进入目标为 `esp32s3` 的 ESP-IDF 工程根目录。确认可以覆盖板上相应的 Flash 区域后，再执行第二条命令。

```bash
idf.py build
idf.py -p "$ESPPORT" flash monitor
```

`build` 只验证工程能否编译。`flash` 负责把固件写入板子，`monitor` 接着显示输出。最好在新固件里加一条容易辨认的启动日志，核对运行的确实是刚构建的版本。

## 2. 连接 127.0.0.1，为什么能访问 Mac 上的串口？

![沙箱通过 yamux 连接 Mac 串口代理，开发板将字节传输与复位控制分开处理](images/sandbox-serial-bridge.svg)

[单独打开串口代理原理图](images/sandbox-serial-bridge.svg)

以读取芯片地址为例，连接经过三处。

1. **Linux 沙箱。** `127.0.0.1` 是沙箱自己的回环地址。`msb-port-agent` 在这里监听，pySerial 根据 `rfc2217://` 前缀选择远程串口协议。
2. **虚拟机与 Mac 之间。** 代理把这条连接放进已有的 `msb exec --stream` 通道。yamux 在同一条连接上区分多条独立的数据流。串口有自己的流，不需要在 Mac 上额外开放同号的 TCP 端口。
3. **Mac 与开发板之间。** Mac 端的 Go 代理打开获准的 `/dev/cu.*`，把串口数据交给驱动，把控制请求转换成驱动操作。开发板的回复沿原路回到沙箱。

因此，排查时应该在 **Mac 上找设备名，在沙箱里查 `ESPPORT`**。这里没有把整台 USB 设备交给 Linux，依赖本地 USB 枚举的软件也不会因此看到这块板。

自己写 Python 工具时，可以用 pySerial 的 `serial_for_url` 打开代理。下面的脚本在沙箱里最多读 64 个字节，等两秒还没读满就返回已有内容。运行前先退出其他监视器，打开端口也可能触发板子复位。

```python
import os
import serial

port = os.environ["ESPPORT"]
with serial.serial_for_url(port, baudrate=115200, timeout=2) as uart:
    data = uart.read(64)
    print(len(data), data.hex(" "))
```

如果打印的长度是 0，说明本次等待期间没有收到字节。固件只在启动时输出一行日志，就可能错过它。可以在监视器打开后按一下 EN，观察是否出现启动信息。

## 3. 代理怎样区分固件字节和控制命令？

串口操作有两类。发送一段固件时，希望每个字节都到达芯片。修改波特率时，希望串口驱动改变工作速度。单纯转发 TCP 字节流，没有约定怎么表达后一类操作。

RFC 2217 定义了 Telnet 的串口控制选项。Sandbox 实现了 pySerial 和 esptool 需要的部分，使用 **8N1**，即 8 个数据位、无校验、1 个停止位，关闭流控。

### 固件里的 FF 会不会被当成指令？

Telnet 用十六进制 `FF` 表示接下来可能有一条指令。要传输字面值 `FF`，发送方就把它写两遍。假设这次要交给串口驱动的内容只有三个字节。

| 观察位置 | 看到的十六进制字节 |
| --- | --- |
| Python 程序写入 | `41 FF 42` |
| RFC 2217 数据流中 | `41 FF FF 42` |
| Mac 串口驱动收到 | `41 FF 42` |

中间多出的一个 `FF` 只用于转义。只测试 `hello` 看不出这类错误，测试固件传输时值得把从 `00` 到 `FF` 的所有字节都跑一遍。

### 怎样请求切换到 460800 波特？

控制端请求切换波特率时，协议里的一条完整请求可以写成下面的十六进制序列。空格仅用于分组。

```text
FF FA   2C   01   00 07 08 00   FF F0
```

`FF FA` 和 `FF F0` 标出这段控制信息的起止。`2C` 是十进制 44，表示串口控制选项。`01` 表示设置波特率，后面的四个字节按大端序表示 460800。可以用 Python 验算。

```python
rate = int.from_bytes(bytes.fromhex("00 07 08 00"), "big")
print(rate)  # 460800
```

Mac 代理解析这条请求，调用驱动修改串口速率，再给客户端回复。ESP32 的 UART 接收引脚不会收到这十个控制字节。要继续正确通信，芯片端也要按烧录协议切到相同的速率。

## 4. 日志能看，为什么还会卡在 Connecting？

能看到日志，说明从板子到电脑的接收方向已经通了。要自动烧录，还要能向芯片发数据，并让它在复位时进入下载模式。

在常见的 ESP32-S3 自动下载电路中，USB 转 UART 芯片提供两组信号。

| 信号 | 在板上做什么 |
| --- | --- |
| TX、RX | 发送与接收串口字节，包括下载命令、固件和日志。 |
| DTR、RTS | 这两根控制线经复位电路影响 GPIO0 和 EN，决定复位时机和启动模式。 |

DTR 全称是 Data Terminal Ready，RTS 是 Request To Send。esptool 通过 RFC 2217 请求 Mac 切换这两根线。具体接线和时序由开发板决定。

**一个有用的对照实验**是手动进入下载模式。对于带 BOOT 和 EN 按键的常见开发板，按住 BOOT，按下并松开 EN，再松开 BOOT，然后重试读取 MAC 地址。ESP32-S3 进入串口下载模式还要求 GPIO46 悬空或为低电平。

如果手动能读、自动失败，优先检查自动复位电路、控制线和时序。如果两种方式都失败，再检查端口选择、串口占用、供电和数据线。

## 5. 两个终端都能看日志，谁来控制开发板？

可以在 Mac 的另一个终端执行 `sandbox ./esp32`，进入同一个运行中的项目。分别在两个沙箱终端中打开前面的 miniterm，观察一块持续打印日志的板子。

- **预期现象**是两个终端都能收到新日志。Mac 底层只打开一次物理串口，同一项目最多允许 32 个串口客户端。
- **先连接串口的进程有控制权。** 它能写数据、换速率、切换 DTR 和 RTS。后来者只能监听，尝试写入会断开自己的连接。一个读取过慢的监听器积压过多时也会被断开。
- **控制权按连接顺序交接。** 第一个客户端退出后，最早仍在线的监听器接管。若还开着第二个监视器，只关掉第一个依然可能烧录失败。

最可靠的烧录顺序是先退出所有监视器，再让 `idf.py flash monitor` 连续完成写入和监看。

## 6. 按现象排查

| 现象 | 优先检查 |
| --- | --- |
| Mac 插拔前后没有新串口 | 换一根能传数据的线，核对板上接口和 USB 转串口驱动。 |
| 沙箱里 `ESPPORT` 为空 | 在 Mac 端用 `--device` 新开项目终端。已有终端不会自动刷新环境变量。 |
| 提示宿主网络已禁用 | 检查项目网络策略是否允许 `host`。设备桥依赖宿主通道。 |
| 有地址，但读不到芯片 | 确认板子已插入，关闭 Mac 和沙箱里的其他串口工具。多设备时显式选端口。 |
| 读到 MAC，日志却是乱码或空白 | 核对固件的日志波特率，以及控制台是否输出到当前 UART。烧录速度和日志速度可以不同。 |
| 拔插后终端没恢复 | 原连接已断开，插回后重新执行命令。烧录中断要重新完整烧录。 |

**退出终端不会撤销授权。** 完成调试后，在 Mac 上执行以下命令关闭设备桥并进入项目。它会断开本项目现有的串口和 ADB 连接。

```bash
sandbox ./esp32 --device=off
```

若要停止整个项目，先保存其他任务，再在 Mac 执行 `sandbox stop ./esp32`。下一次启动时需要重新授权。RFC 2217 自身不提供认证或加密，别把这个端口直接暴露到公网。

## 7. 能通过这条串口管理 TF 卡吗？

假设固件实现了 `sd info` 命令。在串口里输入它，ESP32 收到文本后，通过 SPI 或 SDMMC 查询 TF 卡，再把容量打印回来。这个过程不需要独立读卡器。

以录音为例，16 kHz、16 位、单声道的原始 PCM 每秒有 16,000 × 2 = **32,000 字节**。115200 波特的 UART 采用 8N1 时，每个字节还要加一个起始位和一个停止位，理论上每秒最多传 115,200 ÷ 10 = **11,520 字节**。这档速率装不下实时原始音频，可以让板子写卡，串口只传录音指令、文件名和写入计数。

如果固件只有录音和日志功能，敲入 `sd info` 就不会自动获得文件管理功能。`sd format` 同样需要固件实现，并应在停止录音、关闭文件、确认数据可以清除后才允许执行。想让 Mac 的访达直接显示磁盘，还要另行实现 USB 大容量存储设备功能。

## 8. 本文验证到了哪一步？

在 Linux 上使用 Go 1.26.0、yamux 0.1.2、pySerial 3.5 和 esptool 4.14.0，运行了对应 macOS 构建源码中的 9 项串口测试，全部通过。测试使用真实 TCP 回环监听、yamux 和 RFC 2217 处理逻辑，物理 USB 串口由内存回环模拟。

其中一项互通测试把 `00` 到 `FF` 重复 256 次，共 **65,536 字节**。发送端和另一个监听进程都逐字节核对了回传内容。其他检查覆盖串口选择、控制权交接、速率与控制线设置、模拟拔插和撤销授权。

这组测试没有接入 Mac 实机和 ESP32-S3。具体开发板能否自动复位、完成烧录并运行新程序，仍要依次核对芯片地址、写入校验结果和新固件的启动日志。

## 参考资料

- [RFC 2217 · Telnet Com Port Control Option](https://www.rfc-editor.org/rfc/rfc2217.html)
- [pySerial · 串口 URL、RFC 2217 与普通 TCP 连接](https://pyserial.readthedocs.io/en/latest/url_handlers.html)
- [乐鑫 · ESP32-S3 远程串口支持范围](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/remote-serial-ports.html)
- [乐鑫 · ESP32-S3 启动模式和自动复位电路](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/advanced-topics/boot-mode-selection.html)
- [乐鑫 · esptool 5.x 命令迁移指南](https://docs.espressif.com/projects/esptool/en/latest/esp32s3/migration-guide.html)
- [站内延伸阅读 · ESP-IDF 最小知识集](../speech/esp-idf-minimum.html)
