'use strict';

const api = 'https://ai-morning-fm.kaedai505.chatgpt.site/read/';
const $ = id => document.getElementById(id);
const two = n => String(n).padStart(2, '0');
const element = (tag, text, cls) => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
let list, episode, parts = [], current = 0, state = 'idle';
let context, source, pending, queue, generation = 0;

function show(newState, message) {
  state = newState;
  const label = {idle:'播放全文',loading:'取消加载',playing:'暂停',paused:'继续朗读',
                 error:'重新播放',done:'再听一遍'}[state];
  $('action').textContent = label;
  $('play').setAttribute('aria-label', label);
  $('play').classList.toggle('active', ['playing','loading'].includes(state));
  $('speech').textContent = message;
  $('speech').toggleAttribute('data-error', state === 'error');
  $('position').textContent = (current + 1) + ' / ' + parts.length;
  $('progress').style.width = (state === 'done' ? 100 : 100 * current / parts.length) + '%';
  $('previous').disabled = current === 0;
  $('next').disabled = current === parts.length - 1;
  for (const [i, part] of parts.entries()) {
    if (i === current && !['idle','done'].includes(state)) part.node.setAttribute('aria-current','true');
    else part.node.removeAttribute('aria-current');
  }
}

function stop() {
  generation++;
  if (source) {
    source.onended = null;
    source.stop();
    source.disconnect();
    source = null;
  }
  pending?.abort();
  pending = null;
  queue = null;
}

function follow() {
  if (!$('follow').checked) return;
  const node = parts[current].node;
  const top = $('play').closest('.player').offsetHeight + 16;
  const rect = node.getBoundingClientRect();
  if (rect.top < top || rect.bottom > innerHeight - 24) {
    node.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
}

async function getAudio(index, signal) {
  const {chapter, para} = parts[index];
  const url = api + episode.published.slice(0,10) + '-' + episode.slug + '/' + chapter + '/' + para;
  const response = await fetch(url, {signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
  if (!response.ok || !response.headers.get('Content-Type')?.startsWith('audio/mpeg')) throw Error('speech');
  const data = await response.arrayBuffer();
  if (signal.aborted) return null;
  return context.decodeAudioData(data);
}

// Buffer only the next paragraph in memory. Ignore late responses after a seek or topic change.
function ahead() {
  if (queue || current+1 >= parts.length || !pending) return;
  queue = getAudio(current+1, pending.signal).catch(() => null);
}

async function read(index, run, ready) {
  current = index;
  show('loading','正在合成第 ' + (index+1) + ' 段…');
  try {
    let buffer = ready && await ready;
    if (run !== generation) return;
    if (!buffer) buffer = await getAudio(index,pending.signal);
    if (run !== generation) return;
    if (!buffer || context.state !== 'running') throw Error('context');
    const clip = context.createBufferSource();
    source = clip;
    clip.buffer = buffer;
    clip.connect(context.destination);
    clip.onended = () => {
      if (run !== generation) return;
      clip.disconnect();
      source = null;
      const next = queue;
      queue = null;
      if (index+1 < parts.length) {
        read(index+1, run, next);
      } else {
        pending = null;
        show('done','已读完本期');
        context.suspend().catch(()=>{});
      }
    };
    clip.start();
    show('playing','正在朗读第 ' + (index+1) + ' 段');
    follow();
    ahead();
  } catch {
    if (run !== generation) return;
    stop();
    show('error','此段朗读失败，请点重试');
  }
}

async function start(index) {
  if (index < 0 || index >= parts.length) return;
  stop();
  const run = generation;
  pending = new AbortController();
  try {
    // Unlock Web Audio inside the initial tap, before fetching speech (iOS Safari).
    if (!context || context.state === 'closed') context = new (window.AudioContext || window.webkitAudioContext)();
    const unlock = context.resume();
    current = index;
    show('loading','正在准备朗读…');
    await unlock;
    if (run === generation) await read(index,run);
  } catch {
    if (run !== generation) return;
    stop();
    show('error','浏览器无法播放，请重试');
  }
}

$('play').onclick = async () => {
  if (state === 'loading') {
    stop();
    show(current ? 'paused':'idle','已取消加载');
  } else if (state === 'playing' || (state === 'paused' && source)) {
    const clip = source, pause = state === 'playing';
    try {
      if (pause) await context.suspend();
      else await context.resume();
      if (source !== clip) return;
      show(pause?'paused':'playing',(pause?'已暂停在第 ':'正在朗读第 ') + (current+1) + ' 段');
      if (!pause) follow();
    } catch {
      if (source === clip) {stop();show('error','请重新播放此段');}
    }
  } else start(state === 'done' ? 0 : current);
};
$('previous').onclick = () => start(current-1);
$('next').onclick = () => start(current+1);
$('follow').onchange = () => { if (state === 'playing') follow(); };
$('to-top').onclick = event => {event.preventDefault();window.scrollTo(0,0);};
window.addEventListener('pagehide', () => {
  if (state === 'playing' || state === 'loading' || source) {
    stop();
    show('paused','已暂停');
  }
});

function render() {
  stop();
  episode = list.find(e=>e.slug === location.hash.slice(1)) || list[0];
  const date = episode.published.slice(0,10);
  $('number').textContent = '第 ' + two(episode.number) + ' 期';
  $('date').dateTime = date;
  $('date').textContent = date.replaceAll('-','.');
  $('count').textContent = list.length;
  $('chapters').textContent = episode.chapters.length+' 章';
  $('title').textContent = episode.title;
  document.title = episode.title + ' · 语音博客';
  $('summary').textContent = episode.summary;
  $('notes').href = '../'+episode.note;
  const practice = $('practice');
  practice.hidden = !episode.practice;
  if (episode.practice) practice.href = './'+episode.practice;
  else practice.removeAttribute('href');
  $('text').href = './'+episode.slug+'.txt';
  $('episodes').replaceChildren();
  for (const ep of list) {
    const item = element('a',null,'episode');
    item.href = '#'+ep.slug;
    if (ep === episode) item.setAttribute('aria-current','page');
    item.append(element('span','第 '+two(ep.number)+' 期'), ep.title);
    $('episodes').append(item);
  }
  parts = [];
  current = 0;
  $('transcript').replaceChildren();
  episode.chapters.forEach((chapter,c) => {
    const section = element('section');
    const heading = element('h2',null,'section-heading');
    heading.append(element('span',two(c+1)),chapter.title);
    section.append(heading);
    chapter.paras.forEach((para,p) => {
      const node = element('p',para,'para');
      const index = parts.length;
      node.tabIndex = 0;
      node.setAttribute('role','button');
      node.title = '从这段开始朗读';
      node.onclick = () => { if (!getSelection()?.toString()) start(index); };
      node.onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') {e.preventDefault();start(index);}
      };
      parts.push({chapter:c,para:p,node});
      section.append(node);
    });
    $('transcript').append(section);
  });
  show('idle','点击段落即可从该处朗读');
  $('status').hidden = true;
  $('app').hidden = false;
  $('episodes').querySelector('[aria-current]').scrollIntoView({block:'nearest',inline:'nearest'});
  window.scrollTo(0,0);
}

fetch('./episodes.json',{cache:'no-cache'}).then(r=>{
  if (!r.ok) throw Error('transcripts');
  return r.json();
}).then(items=>{
  list=items;
  render();
  window.addEventListener('hashchange',render);
}).catch(()=>{ $('status').textContent='文字稿暂时无法加载，请刷新页面。'; });
