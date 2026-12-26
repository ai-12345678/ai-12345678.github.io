"use strict";

const byId = (id) => document.getElementById(id);
const sound = byId("sound");
const seek = byId("seek");
const play = byId("play");
const speed = byId("speed");
const pad = (n) => String(n).padStart(2, "0");
const clock = (s) => pad(Math.floor(s / 60)) + ":" + pad(s % 60);
const lengthText = (ep) => clock(Math.round(ep.duration));
let catalog = [];
let current;
let chapter = -1;
let deferredPosition = null;
let lastSaved = -1;

function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function storePosition() {
  if (!current || deferredPosition !== null || !sound.readyState) return;
  const seconds = Math.floor(sound.currentTime);
  if (lastSaved === seconds) return;
  lastSaved = seconds;
  try {
    const key = "voice-blog:" + current.slug;
    if (seconds < 4 || seconds >= current.duration - 2) localStorage.removeItem(key);
    else localStorage.setItem(key, String(seconds));
  } catch { /* Storage may be unavailable in a private window. */ }
}

function refresh() {
  if (!current) return;
  const seconds = deferredPosition ?? sound.currentTime;
  const t = Math.min(1, seconds / current.duration);
  const shown = sound.ended && deferredPosition === null ? lengthText(current) : clock(Math.floor(seconds));
  seek.value = seconds;
  seek.setAttribute("aria-valuetext", shown + " / " + lengthText(current));
  byId("now").textContent = shown;
  byId("played").setAttribute("offset", t);
  byId("waiting").setAttribute("offset", t);
  byId("needle").style.left = (t * 100) + "%";
  const index = current.chapters.filter((c) => c.start <= seconds + 0.001).length - 1;
  if (index !== chapter) {
    chapter = index;
    document.querySelectorAll("[data-chapter]").forEach((btn) => {
      if (Number(btn.dataset.chapter) === index) btn.setAttribute("aria-current", "true");
      else btn.removeAttribute("aria-current");
    });
  }
}

function move(seconds) {
  const pos = Math.max(0, Math.min(seconds, current.duration));
  if (sound.readyState >= 1) {
    deferredPosition = null;
    sound.currentTime = pos;
  } else deferredPosition = pos;
  refresh();
}

function audioError(message) {
  byId("audio-error").textContent = message;
  byId("audio-error").hidden = false;
}

async function start() {
  byId("audio-error").hidden = true;
  try {
    await sound.play();
  } catch (err) {
    if (err.name !== "AbortError") audioError("未能播放，请再轻点播放键，或直接下载 MP3。");
  }
}

function showText(show) {
  byId("chapters").hidden = show;
  byId("transcript").hidden = !show;
  byId("chapters-tab").setAttribute("aria-pressed", String(!show));
  byId("text-tab").setAttribute("aria-pressed", String(show));
}

function listChapters(ep) {
  const list = byId("chapters");
  const text = byId("transcript");
  list.replaceChildren();
  text.replaceChildren();
  ep.chapters.forEach((c, index) => {
    const btn = element("button", "", "chapter");
    btn.append(element("span", pad(index + 1)), document.createTextNode(c.title),
               element("time", clock(Math.round(c.start))));
    const cue = element("button", c.title, "cue");
    cue.append(element("time", clock(Math.round(c.start))));
    for (const b of [btn, cue]) {
      b.type = "button";
      b.dataset.chapter = index;
      b.setAttribute("aria-label", "从 " + clock(Math.round(c.start)) + " 播放 " + c.title);
      b.onclick = () => { move(c.start); start(); };
    }
    list.append(btn);
    text.append(cue, ...c.paras.map(p => element("p", p)));
  });
  const link = element("a", "下载文字稿 ↓");
  link.href = "./" + ep.slug + ".txt";
  link.download = ep.slug + ".txt";
  text.append(link);
}

function selectEpisode(ep) {
  if (current === ep) return;
  storePosition();
  sound.pause();
  current = ep;
  lastSaved = -1;
  chapter = -1;
  byId("audio-error").hidden = true;
  document.title = ep.title + " · 语音博客";
  byId("title").textContent = ep.title;
  byId("ep-number").textContent = "第 " + pad(ep.number) + " 期";
  byId("date").dateTime = ep.published;
  byId("date").textContent = ep.published.slice(0, 10).replaceAll("-", ".");
  const secs = Math.round(ep.duration);
  byId("duration").textContent = Math.floor(secs / 60) + " 分 " + pad(secs % 60) + " 秒";
  byId("summary").textContent = ep.summary;
  byId("notes").href = "../" + ep.note;
  byId("end").textContent = lengthText(ep);
  byId("download").href = "./" + ep.slug + ".mp3";
  byId("download").download = ep.slug + ".mp3";
  document.querySelectorAll(".episode").forEach(a => {
    if (a.hash === "#" + ep.slug) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  // Amplitudes are measured from each published episode, in equal time windows.
  byId("bars").setAttribute("d", ep.waveform.map((h,i) =>
    "M" + (i * 5 + 1) + "," + (50 - h / 2) + "h3v" + h + "h-3z").join(" "));
  seek.max = ep.duration;
  listChapters(ep);
  showText(false);
  deferredPosition = 0;
  try {
    const old = Number(localStorage.getItem("voice-blog:" + ep.slug));
    if (old > 0 && old < ep.duration - 2) deferredPosition = old;
  } catch { /* Resume is optional. */ }
  sound.src = byId("download").href;
  sound.defaultPlaybackRate = sound.playbackRate = Number(speed.value);
  refresh();
  if ("mediaSession" in navigator && "MediaMetadata" in window) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: ep.title, artist: "AI 工程早报", album: "语音博客",
      artwork: [{src: "./cover.jpg", sizes: "1800x1800", type: "image/jpeg"}]
    });
  }
}

function fromHash() {
  selectEpisode(catalog.find(ep => "#" + ep.slug === location.hash) || catalog[0]);
}

function init(items) {
  catalog = items;
  byId("count").textContent = items.length + " 期";
  for (const ep of items) {
    const a = element("a", "", "episode");
    a.href = "#" + ep.slug;
    a.append(element("span", "第 " + pad(ep.number) + " 期　·　" + lengthText(ep)), element("b", ep.title));
    a.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      if (location.hash !== a.hash) history.pushState(null, "", a.hash);
      selectEpisode(ep);
      if (sound.paused) start();
      window.scrollTo({top:0, behavior:"instant"});
    });
    byId("episodes").append(a);
  }
  fromHash();
  window.addEventListener("hashchange", fromHash);
  byId("app").hidden = false;
  byId("status").hidden = true;
}

play.onclick = () => sound.paused ? start() : sound.pause();
byId("chapters-tab").onclick = () => showText(false);
byId("text-tab").onclick = () => showText(true);
seek.oninput = () => move(Number(seek.value));
speed.onchange = () => { sound.defaultPlaybackRate = sound.playbackRate = Number(speed.value); };
document.querySelectorAll("[data-skip]").forEach(btn => {
  btn.onclick = () => move((deferredPosition ?? sound.currentTime) + Number(btn.dataset.skip));
});
for (const e of ["play", "pause", "ended"]) {
  sound.addEventListener(e, () => {
    play.classList.toggle("playing", !sound.paused);
    play.setAttribute("aria-label", sound.paused ? "播放" : "暂停");
    refresh();
  });
}
sound.addEventListener("loadedmetadata", () => {
  if (deferredPosition !== null) move(deferredPosition);
});
sound.addEventListener("timeupdate", () => { refresh(); storePosition(); });
window.addEventListener("pagehide", storePosition);
sound.addEventListener("error", () => audioError("音频加载失败，请刷新页面，或通过 MP3 链接收听。"));

const box = byId("box");
byId("subscribe").onclick = (e) => {
  if (!box.showModal) return;
  e.preventDefault();
  byId("copy-status").textContent = "";
  box.showModal();
};
byId("copy").onclick = async () => {
  const rss = byId("rss");
  try {
    await navigator.clipboard.writeText(rss.value);
    byId("copy-status").textContent = "已复制订阅地址";
  } catch {
    rss.focus();
    rss.setSelectionRange(0, rss.value.length);
    byId("copy-status").textContent = "地址已选中，请手动复制。";
  }
};

fetch("./episodes.json").then((res) => {
  if (!res.ok) throw new Error("Catalog unavailable");
  return res.json();
}).then(init).catch(() => {
  const link = element("a", "打开 RSS 订阅源收听");
  link.href = "./feed.xml";
  byId("status").replaceChildren("暂时无法加载节目。", link);
});
