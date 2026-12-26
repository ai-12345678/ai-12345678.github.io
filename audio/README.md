# 语音博客 · AI 工程早报

[在线收听](https://ai-12345678.github.io/audio/) · [订阅 RSS](https://ai-12345678.github.io/audio/feed.xml)

从一个熟悉的场景出发，花几分钟听懂一个工程问题。内容覆盖语音技术、模型推理与嵌入式开发。每期都有中文旁白、可跳转的章节、文字稿以及附一手来源的技术笔记。网页支持调速、前后跳转 15 秒和在本机续听。

## 节目目录

| 期数 | 题目 | 收听与阅读 |
| --- | --- | --- |
| 02 | 从通电到开口，谁启动了 FreeRTOS？ | [收听 06:24](https://ai-12345678.github.io/audio/#freertos) · [MP3](https://ai-12345678.github.io/audio/freertos.mp3) · [原理笔记](../speech/freertos-esp32s3-boot.md) |
| 01 | CosyVoice 的 9 倍加速，快在哪儿？ | [收听 05:47](https://ai-12345678.github.io/audio/#cosyvoice) · [MP3](https://ai-12345678.github.io/audio/cosyvoice.mp3) · [原理笔记](../models/cosyvoice-inference-speed.md) |

在 iPhone 上，打开「播客」中的「资料库」，轻点「更多」→「通过 URL 关注节目」，粘贴下方的[公开订阅地址](https://ai-12345678.github.io/audio/feed.xml)。也可以在网页右上角点击「订阅节目」复制。新节目沿用同一条 RSS。

```text
https://ai-12345678.github.io/audio/feed.xml
```

## 新增一期的流程

1. 从官方文档、源码或论文核对关键事实。先讲清一个实际问题，再沿事件顺序解释原理。每期保留一个能自己观察或复算的小例子。稿子里读自然语言，网址、长命令与代码留在笔记里。
2. 在对应的文档目录写 Markdown 技术笔记，按主题更新学习路线。链接 `../audio/index.html#<slug>` 可以直接定位这一期。标清版本、假设、引用的测试和真实运行结果。
3. 在 `audio/src/` 新建一份以小写英文短名命名的 JSON，参考 [freertos.json](https://github.com/ai-12345678/ai-12345678.github.io/blob/main/audio/src/freertos.json)。按顺序填入新期号、带 `+08:00` 的发布时间、题目、摘要、笔记发布路径和各章的标题与正文段落。可用 `pronounce` 字典单独调整朗读。使用已确认的中文音色云扬，语速为 -6%。节目内容将公开，勿放入私人信息、访问令牌或未公开材料。
4. 运行下方的制作命令。脚本只合成指定的新一期，以音频实测时间写入 MP3 章节，并为全部节目更新 `episodes.json`、带时间的文字稿与 `feed.xml`。节目按发布时间倒序显示。保留历史期号和文件名，避免订阅端把旧集识别为新集。
5. 更新上方的节目目录。抽听开头、各章交接、外文缩写、数字和末尾。检查音量、时长与下载文件，确保章节跳转、文字稿和笔记都对应当前节目。
6. 构建全站并检查手机和桌面布局。在 main 上发布后，核对 Pages 部署、线上订阅源以及 MP3 的完整长度和分段请求。只提交成品与源码，缓存、临时试听文件和 `_site/` 留在本地。

### 本地制作

在仓库根目录使用 Python 3.11 或更高版本、FFmpeg、ffprobe 和 Pandoc。合成会把公开口播稿发送到微软语音服务，重建已有节目的索引只读取本地文件。下面以已有的一期作为命名示例。新增时将命令末尾的 `freertos` 换成新文件名，不带扩展名。

```bash
python -m pip install -r requirements.txt -r audio/src/requirements.txt
python audio/src/produce.py freertos
```

同名 MP3 已存在时会停止。编辑已发布节目时，在确认需要重制的那一期后使用 `--replace`。默认缓存位于 `~/.cache/ai-audio-blog`，可以用 `--cache` 指定其他目录。仅重建索引、构建与预览时执行以下命令。

```bash
python audio/src/produce.py
python hack/build-pages.py
python -m http.server 8000 --directory _site
```

预览地址是 [本地语音博客](http://localhost:8000/audio/)。Pages 直接复制 `audio/` 中的静态成品，跳过 `src/`，部署期间无需再次调用合成服务。网页播放器和 RSS 共用同一份 MP3。

[Apple 关于通过 URL 添加节目的说明](https://support.apple.com/zh-cn/guide/iphone/iph19bb8e705/27/ios/27) · [RSS 要求](https://podcasters.apple.com/support/823-podcast-requirements)
