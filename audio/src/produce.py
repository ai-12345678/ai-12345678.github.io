"""Render one episode locally. Rebuild both public indexes from the checked MP3 files."""
import argparse
import asyncio
import datetime as dt
from email.utils import format_datetime
import hashlib
import json
import math
import os
from pathlib import Path
import re
import subprocess
import tempfile
from xml.etree import ElementTree as ET

from mutagen import id3
from mutagen.mp3 import MP3

SRC = Path(__file__).resolve().parent
OUT = SRC.parent
URL = "https://ai-12345678.github.io/audio/"
SHOW = "语音博客 · AI 工程早报"
AUTHOR = "AI 工程早报"
VOICE = "zh-CN-YunyangNeural"
RATE = "-6%"
SAY = {"FlashCosyVoice": "Flash Cosy Voice", "CosyVoice": "Cosy Voice",
       "ESP32-S3": "E S P 三十二，S 三", "FreeRTOS": "Free R T O S",
       "app_main": "App Main", "ROM": "R O M", "BOOT": "Boot",
       "H800": "H 八百", "L20": "L 二十", "vLLM": "V L L M", "KV 缓存": "K V 缓存"}


def load_episode(path):
    item = json.loads(path.read_text(encoding="utf-8"))
    item["slug"] = path.stem
    if not re.fullmatch("[a-z0-9]+(?:-[a-z0-9]+)*", path.stem):
        raise ValueError(f"Invalid episode name: {path.stem}")
    pub = dt.datetime.fromisoformat(item["published"])
    if pub.utcoffset() != dt.timedelta(hours=8) or item["number"] < 1 or not item["chapters"]:
        raise ValueError(f"Check publication time, number and chapters: {path}")
    if not all(c["title"] and c["paras"] and all(p.strip() for p in c["paras"]) for c in item["chapters"]):
        raise ValueError(f"Missing title or paragraph in {path}")
    return item


def duration(path):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
                                          "format=duration", "-of", "csv=p=0", str(path)]))


async def synthesize(text, cache):
    import edge_tts
    from edge_tts.network import SSL_CTX
    SSL_CTX.load_default_certs()
    name = hashlib.sha256((text + VOICE + RATE + edge_tts.__version__).encode()).hexdigest()
    dest = cache / (name + ".mp3")
    if not dest.exists():
        tmp = dest.with_suffix(".partial.mp3")
        await edge_tts.Communicate(text, VOICE, rate=RATE, connect_timeout=15,
                                   receive_timeout=60, max_retries=1).save(str(tmp))
        if duration(tmp) < max(0.3, len(text) / 10):
            raise ValueError("Speech shorter than expected. Check the paragraph.")
        tmp.replace(dest)
    info = MP3(dest).info
    if (info.bitrate, info.sample_rate, info.channels) != (48000, 24000, 1):
        raise ValueError(f"Unexpected TTS format: {dest}")
    return dest


async def render(item, cache, dest):
    cache.mkdir(exist_ok=True, parents=True)
    tags = id3.ID3()
    ids = []
    elapsed = 0
    with tempfile.TemporaryDirectory() as folder:
        raw = Path(folder) / "speech.mp3"
        with raw.open("wb") as output:
            for n, chapter in enumerate(item["chapters"], start=1):
                text = " ".join(chapter["paras"])
                for key, val in {**SAY, **item.get("pronounce", {})}.items():
                    text = text.replace(key, val)
                audio = await synthesize(text, cache)
                output.write(audio.read_bytes())
                start = elapsed
                elapsed += round(duration(audio) * 1000)
                ids.append(f"sec{n}")
                tags.add(id3.CHAP(element_id=ids[-1], start_time=start, end_time=elapsed,
                                  start_offset=0xffffffff, end_offset=0xffffffff,
                                  sub_frames=[id3.TIT2(encoding=1, text=[chapter["title"]])]))
                print(f'{start / 1000:7.3f}  {chapter["title"]}', flush=True)
        subprocess.run(["ffmpeg", "-nostdin", "-y", "-v", "error", "-xerror", "-i", str(raw),
                        "-af", "aresample=96000,volume=8.4dB,alimiter=limit=0.78:attack=4:release=50:level=false:latency=true,aresample=44100",
                        "-ar", "44100", "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "80k",
                        "-id3v2_version", "0", "-write_xing", "1", str(dest)], check=True)
    tags.add(id3.CTOC(element_id="toc", flags=3, child_element_ids=ids,
                      sub_frames=[id3.TIT2(encoding=1, text=["本期章节"])]))
    for tag, value in [(id3.TIT2, item["title"]), (id3.TALB, SHOW), (id3.TPE1, AUTHOR),
                       (id3.TCON, "Podcast"), (id3.TLEN, str(elapsed)),
                       (id3.TDRC, item["published"][:10]), (id3.TRCK, str(item["number"]))]:
        tags.add(tag(encoding=1, text=[value]))
    tags.add(id3.APIC(encoding=0, mime="image/jpeg", type=3, desc="Cover", data=(SRC / "id3.jpg").read_bytes()))
    tags.add(id3.WXXX(encoding=0, desc="Episode", url=URL + "#" + item["slug"]))
    tags.save(dest, v2_version=3)
    if abs(duration(dest) - elapsed / 1000) > 0.25:
        raise ValueError("Rendered audio and chapter lengths disagree")


def waveform(path):
    pcm = subprocess.check_output(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", str(path),
                                   "-map", "0:a:0", "-ar", "4000", "-ac", "1", "-f", "s16le", "-"])
    samples = memoryview(pcm).cast("h")
    bins = 176
    rms = []
    for i in range(bins):
        buf = samples[i * len(samples) // bins:(i + 1) * len(samples) // bins]
        rms.append(math.sqrt(sum(v * v for v in buf) / len(buf)))
    lo, hi = min(rms), max(rms)
    if hi <= lo:
        raise ValueError("Empty waveform")
    return [round(10 + 88 * ((v - lo) / (hi - lo)) ** 1.28) for v in rms]


def index_episode(item, audio):
    data = MP3(audio)
    frames = sorted(data.tags.getall("CHAP"), key=lambda f: f.start_time)
    if str(data["TIT2"]) != item["title"] or str(data["TRCK"]) != str(item["number"]):
        raise ValueError(f"ID3 title or number mismatch: {audio}")
    text = [item["title"], f'{SHOW}  ·  第 {item["number"]:02d} 期  ·  {item["published"][:10]}']
    elapsed = 0
    for c, f in zip(item["chapters"], frames, strict=True):
        if f.start_time != elapsed or f.end_time <= elapsed or str(f.sub_frames["TIT2"]) != c["title"]:
            raise ValueError(f"Chapter mismatch: {audio}")
        elapsed = f.end_time
        c["start"] = f.start_time / 1000
        m, s = divmod(round(c["start"]), 60)
        text.extend(["", f'[{m:02d}:{s:02d}] {c["title"]}', "", "\n\n".join(c["paras"])])
    if abs(elapsed / 1000 - data.info.length) > 0.25:
        raise ValueError(f"Audio and chapter lengths disagree: {audio}")
    if not (OUT.parent / Path(item["note"]).with_suffix(".md")).is_file():
        raise FileNotFoundError(item["note"])
    item.update(duration=elapsed / 1000, size=audio.stat().st_size, waveform=waveform(audio))
    item.pop("pronounce", None)
    return "\n".join(text) + "\n"


def rss(items):
    def add(parent, tag, value=None, **attrs):
        node = ET.SubElement(parent, tag, attrs)
        if value is not None:
            node.text = str(value)
        return node

    root = ET.Element("rss", {"version": "2.0", "xmlns:atom": "http://www.w3.org/2005/Atom",
                              "xmlns:itunes": "http://www.itunes.com/dtds/podcast-1.0.dtd",
                              "xmlns:podcast": "https://podcastindex.org/namespace/1.0"})
    channel = add(root, "channel")
    add(channel, "title", SHOW)
    add(channel, "link", URL)
    add(channel, "atom:link", href=URL + "feed.xml", rel="self", type="application/rss+xml")
    add(channel, "language", "zh-cn")
    add(channel, "description", "从一个熟悉的场景出发，用几分钟听懂一个工程问题。覆盖语音合成、模型推理与嵌入式开发，附分章音频、文字稿和源码笔记。")
    add(channel, "itunes:author", AUTHOR)
    add(channel, "itunes:type", "episodic")
    add(channel, "itunes:category", text="Technology")
    add(channel, "itunes:explicit", "false")
    add(channel, "itunes:image", href=URL + "cover.jpg")
    image = add(channel, "image")
    add(image, "url", URL + "cover.jpg")
    add(image, "title", SHOW)
    add(image, "link", URL)
    add(channel, "lastBuildDate", format_datetime(dt.datetime.fromisoformat(items[0]["published"])))
    for ep in items:
        slug = ep["slug"]
        node = add(channel, "item")
        add(node, "title", ep["title"])
        add(node, "link", URL + "#" + slug)
        add(node, "guid", f'ai-12345678.github.io/audio/{slug}-{ep["number"]:03d}', isPermaLink="false")
        add(node, "pubDate", format_datetime(dt.datetime.fromisoformat(ep["published"])))
        add(node, "description", ep["summary"] + "\n\n技术笔记与源码\nhttps://ai-12345678.github.io/" + ep["note"] + "\n\nAI 合成旁白 · 微软云扬")
        add(node, "itunes:episode", ep["number"])
        add(node, "itunes:episodeType", "full")
        add(node, "itunes:duration", round(ep["duration"]))
        add(node, "itunes:explicit", "false")
        add(node, "enclosure", url=URL + slug + ".mp3", length=str(ep["size"]), type="audio/mpeg")
        add(node, "podcast:transcript", url=URL + slug + ".txt", type="text/plain", language="zh-CN")
    ET.indent(root)
    return ET.tostring(root, encoding="unicode", xml_declaration=True) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("slug", nargs="?", help="Render just this episode before indexing")
    parser.add_argument("--cache", type=Path, default=Path.home() / ".cache" / "ai-audio-blog")
    parser.add_argument("--replace", action="store_true", help="Re-render an existing episode")
    args = parser.parse_args()
    items = [load_episode(path) for path in sorted(SRC.glob("*.json"))]
    items.sort(key=lambda x: x["published"], reverse=True)
    if len({e["number"] for e in items}) != len(items):
        parser.error("Episode number already exists")
    if args.slug and not any(e["slug"] == args.slug for e in items):
        parser.error("Unknown episode")
    with tempfile.TemporaryDirectory(dir=OUT) as d:
        stage = Path(d)
        for ep in items:
            slug = ep["slug"]
            path = OUT / (slug + ".mp3")
            if slug == args.slug:
                if path.exists() and not args.replace:
                    parser.error(f"{path.name} exists. Use --replace only for an intentional edit")
                path = stage / path.name
                asyncio.run(render(ep, args.cache, path))
            text = index_episode(ep, path)
            (stage / (slug + ".txt")).write_text(text, encoding="utf-8")
            print(slug, ep["duration"], ep["size"])
        (stage / "episodes.json").write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        feed = rss(items)
        ET.fromstring(feed)
        (stage / "feed.xml").write_text(feed, encoding="utf-8")
        for f in stage.iterdir():
            os.replace(f, OUT / f.name)


if __name__ == "__main__":
    main()
