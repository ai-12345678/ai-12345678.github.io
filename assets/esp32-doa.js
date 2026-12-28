// Far-field, horizontal plane, angles clockwise from the front.
// Keep the static illustration available for print, EPUB and readers without JS.
(() => {
  "use strict";
  const root = document.getElementById("doa-demo");
  if (!root) return;
  const spacing = 0.06, speed = 343, rate = 16000;
  const panel = document.createElement("div");
  panel.className = "doa-panel";
  panel.innerHTML = `
    <style>
      article:has(#doa-demo) { overflow-wrap: anywhere; }
      article:has(#doa-demo) td, article:has(#doa-demo) th { vertical-align: top; }
      #doa-demo { scroll-margin-top: 1rem; }
      #doa-demo .doa-panel {
        margin: 20px 0; padding: clamp(12px, 2.6vw, 22px);
        border: 1px solid #d0dfeb; background: #f6f9fc; border-radius: 14px;
        font-variant-numeric: tabular-nums; color: #193342; font-size: 15px;
      }
      #doa-demo .doa-head, #doa-demo .doa-readout {
        display: flex; align-items: center; justify-content: space-between;
        gap: 6px 14px; flex-wrap: wrap;
      }
      #doa-demo .doa-head label, #doa-demo .doa-head button {
        display: flex; align-items: center; gap: 8px;
      }
      #doa-demo .doa-head label::before, #doa-demo button::before {
        content: ""; width: 10px; height: 10px; border-radius: 50%;
        border: 2px solid #0969ba; box-sizing: border-box;
      }
      #doa-demo .doa-head label::before { background: #0969ba; }
      #doa-demo button {
        color: #075aa9; background: white; border: 1px solid #bbcfe0;
        padding: 7px 12px; border-radius: 9px; font: inherit; cursor: pointer;
      }
      #doa-demo button:hover:enabled { background: #eaf4ff; }
      #doa-demo button:disabled { color: #566577; cursor: default; }
      #doa-demo input { display: block; margin: 8px 0 0; width: 100%; height: 32px; accent-color: #0969ba; cursor: pointer; }
      #doa-demo .doa-scale { display: flex; justify-content: space-between; color: #526577; font-size: 13px; }
      #doa-demo .doa-figures {
        display: grid; grid-template-columns: minmax(0, 0.84fr) minmax(0, 1.16fr);
        align-items: center; gap: 20px; margin: 14px 0;
      }
      #doa-demo svg { display: block; margin: auto; width: 100%; height: auto; }
      #doa-demo .doa-readout { padding-top: 12px; border-top: 1px solid #d0dfeb; }
      #doa-demo .doa-readout b { color: #075aa9; }
      #doa-demo .doa-fixed { display: none; }
      @media (max-width: 755px) {
        #doa-demo .doa-figures { grid-template-columns: minmax(0,1fr); gap: 8px; }
        #doa-demo svg:first-child { max-width: 295px; }
        #doa-demo svg:last-child { max-width: 420px; }
        article:has(#doa-demo) th, article:has(#doa-demo) td { font-size: 14px; padding: 5px; }
      }
      @media (max-width: 480px) {
        #doa-demo .doa-panel { margin-inline: -8px; font-size: 14px; }
        article:has(#doa-demo) table, article:has(#doa-demo) tbody, article:has(#doa-demo) tr,
        article:has(#doa-demo) td { display: block; }
        article:has(#doa-demo) thead { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; overflow: hidden; }
        article:has(#doa-demo) tr { margin-bottom: 1em; border: 1px solid #d8dee4; border-radius: 8px; }
        article:has(#doa-demo) td { padding: 6px 10px; border: none; }
        article:has(#doa-demo) td:first-child { font-weight: 600; background: #f6f8fa; }
        article:has(#doa-demo) td:last-child { color: #425669; }
      }
      @media print {
        #doa-demo .doa-live { display: none; }
        #doa-demo .doa-panel { padding: 0; border: 0; }
        #doa-demo .doa-fixed { display: block; }
      }
    </style>
    <div class="doa-live">
      <div class="doa-head">
        <label for="doa-angle"><b id="doa-source"></b></label>
        <button type="button" id="doa-swap"></button>
      </div>
      <input id="doa-angle" type="range" min="0" max="360" value="30" step="1" aria-label="声源方位角，正前零度，顺时针增加">
      <div class="doa-scale" aria-hidden="true"><span>0°</span><span>90°</span><span>180°</span><span>270°</span><span>360°</span></div>
      <div class="doa-figures">
        <svg viewBox="0 0 300 248" role="img" aria-label="左、右麦克风相距 6 厘米。实心点是声源，空心点是时差相同的镜像位置。">
          <g transform="translate(150 124)" font-size="15" text-anchor="middle" fill="#254152">
            <circle r="95" fill="#fff" stroke="#b7c9d7"/>
            <path d="M0 -95V95M-95 0H95" stroke="#d0dfeb" fill="none"/>
            <text y="-107">前 0°</text><text y="117">后 180°</text>
            <text x="-118" y="5">左</text><text x="118" y="5">右</text>
            <g id="doa-mirror">
              <line x1="0" y1="0" x2="0" y2="-95" stroke="#678198" stroke-width="1.7" stroke-dasharray="4 4"/>
              <circle cy="-95" r="6" fill="white" stroke="#0969ba" stroke-width="2"/>
            </g>
            <g id="doa-point">
              <line x1="0" y1="0" x2="0" y2="-95" stroke="#0969ba" stroke-width="2.5"/>
              <circle cy="-95" r="8" fill="#0969ba" stroke="white" stroke-width="2"/>
            </g>
            <rect x="-59" y="-15" width="118" height="30" rx="15" fill="#eef4f8" stroke="#9eb3c5"/>
            <text x="-41" y="5">左</text><text y="5">6 cm</text><text x="41" y="5">右</text>
          </g>
        </svg>
        <svg viewBox="0 0 374 216" role="img" aria-label="两路波形峰值的横向距离表示时差，时间向右增加，单位为微秒。">
          <g fill="#254152" font-size="17">
            <text x="187" y="20" text-anchor="middle" font-weight="600" id="doa-delay"></text>
            <text x="0" y="68">左麦</text><text x="0" y="144">右麦</text>
            <path d="M44 62H356 M44 138H356" stroke="#c6d4df"/>
            <path id="doa-bracket" fill="none" stroke="#678198" stroke-width="1.3"/>
            <g fill="none" stroke="#0969ba" stroke-width="2.4" stroke-linejoin="round">
              <path id="doa-left"/><path id="doa-right"/>
            </g>
            <circle cy="37" r="3.5" id="doa-lmark" fill="#0969ba"/>
            <circle cy="113" r="3.5" id="doa-rmark" fill="#0969ba"/>
            <path stroke="#a6bacb" d="M44 179H356M44 179v5M122 179v5M200 179v5M278 179v5M356 179v5"/>
            <g text-anchor="middle" font-size="16" fill="#526577">
              <text x="12" y="205">μs</text><text x="44" y="205">0</text><text x="122" y="205">125</text>
              <text x="200" y="205">250</text><text x="278" y="205">375</text><text x="356" y="205">500</text>
            </g>
          </g>
        </svg>
      </div>
      <div class="doa-readout" aria-live="polite" aria-atomic="true">
        <span id="doa-samples"></span><span>双麦组件理想读数 <b id="doa-reading"></b></span>
      </div>
    </div>`;
  const el = id => panel.querySelector("#doa-" + id);
  const angle = el("angle");
  const swap = el("swap");
  const mirror = a => (540 - a) % 360;

  // Same band-limited-looking pulse in both channels. Only the relative delay matters.
  function waveform(center, baseline) {
    const parts = [];
    for (let x = 44; x <= 356; x++) {
      const u = (x - center) / 39;
      const y = baseline - 25 * Math.cos(2.66 * u) * Math.exp(-0.72 * u * u);
      parts.push((x === 44 ? "M" : "L") + x + " " + y.toFixed(2));
    }
    return parts.join(" ");
  }

  function update() {
    const a = angle.valueAsNumber;
    const other = mirror(a);
    // The linear array folds the rear half-plane onto the front.
    const offset = a <= 90 ? a : a <= 270 ? 180 - a : a - 360;
    const dt = spacing * Math.sin(offset * Math.PI / 180) / speed;
    const ahead = dt > 0 ? "右麦" : "左麦";
    const time = Math.abs(dt) * 1e6;
    const delay = dt === 0 ? "两麦同时收到" : ahead + "早到 " + time.toFixed(1) + " μs";
    el("source").textContent = "声源方位 " + a + "°";
    swap.disabled = a === other;
    swap.textContent = swap.disabled ? "镜像位置重合" : "切换到镜像位置 " + other + "°";
    el("point").setAttribute("transform", "rotate(" + a + ")");
    el("mirror").setAttribute("transform", "rotate(" + other + ")");
    el("mirror").setAttribute("visibility", swap.disabled ? "hidden" : "visible");
    el("delay").textContent = delay;
    angle.setAttribute("aria-valuetext", a + " 度，" + delay);
    el("samples").textContent = "相差 " + (Math.abs(dt) * rate).toFixed(2) + " 个采样间隔 · 16 kHz";
    el("reading").textContent = (90 + offset) + "°";

    // 312 plot units span 500 microseconds. Center the two peaks around 250 μs.
    const dx = dt * 1e6 * 312 / 1000;
    const L = 200 + dx, R = 200 - dx;
    el("left").setAttribute("d", waveform(L, 62));
    el("right").setAttribute("d", waveform(R, 138));
    el("lmark").setAttribute("cx", L);
    el("rmark").setAttribute("cx", R);
    el("bracket").setAttribute("d", "M" + L + " 37V97H" + R + "V113");
  }

  angle.addEventListener("input", update);
  swap.addEventListener("click", () => {
    angle.value = mirror(angle.valueAsNumber);
    update();
  });
  update();
  const fallback = root.querySelector("img");
  if (fallback) {
    fallback.classList.add("doa-fixed");
    panel.appendChild(fallback);
  }
  root.appendChild(panel);
})();
