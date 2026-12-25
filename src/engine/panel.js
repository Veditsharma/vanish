import { getConfig, onConfig, setConfig } from './config.js';

function createPanel(getActive) {
  let host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;top:12px;right:12px;z-index:2147483647';
  let root = host.attachShadow({
    mode: 'closed',
  });
  root.innerHTML = `
  <style>
    .box{font:12px/1.35 -apple-system,system-ui,sans-serif;color:#eee;background:rgba(18,18,22,.94);border:1px solid #333;border-radius:10px;padding:10px;width:200px;box-shadow:0 6px 24px rgba(0,0,0,.4)}
    .row{display:flex;gap:4px;margin:6px 0}
    button{flex:1;font:inherit;color:#eee;background:#2a2a32;border:1px solid #3a3a44;border-radius:6px;padding:5px 2px;cursor:pointer}
    button.on{background:#5b5bd6;border-color:#7777ee}
    button:hover{filter:brightness(1.2)}
    .head{display:flex;justify-content:space-between;align-items:center;font-weight:600}
    .dot{width:8px;height:8px;border-radius:50%;background:#888;display:inline-block;margin-right:6px}
    .live .dot{background:#3ddc84}.cov .dot{background:#f5a524}.err .dot{background:#f31260}
    canvas{width:100%;border-radius:6px;background:#000;display:block}
    #st{color:#bbb;min-height:32px;margin:6px 0 2px}
    label{display:flex;justify-content:space-between;align-items:center;gap:8px;color:#bbb}
    input[type=range]{width:90px}
    .mini{width:26px;height:26px;border-radius:50%;background:#5b5bd6;border:2px solid #fff;cursor:pointer}
    .hide{display:none}
  </style>
  <div id="mini" class="mini hide" title="Vanish"></div>
  <div class="box" id="box">
    <div class="head"><span id="ttl"><span class="dot"></span>Vanish</span><button id="min" style="flex:none;width:24px;padding:1px">\u2013</button></div>
    <canvas id="pv" width="160" height="90"></canvas>
    <div id="st"></div>
    <div class="row"><button id="snap" style="background:#7c3aed;border-color:#a78bfa;font-weight:600">Snap</button></div>
    <div class="row"><button data-e="none">Normal</button><button data-e="erase">Erase me</button><button data-e="cover">Cover</button></div>
    <div class="row"><button id="plate">Take room photo</button></div>
    <label><span>Keep room live</span><input type="checkbox" id="live"></label>
    <label><span>Edge grow</span><input type="range" id="grow" min="0" max="40"></label>
  </div>`;
  let $2 = (s2) => root.querySelector(s2);
  let box = $2('#box');
  let mini = $2('#mini');
  let st2 = $2('#st');
  let ttl = $2('#ttl');
  let pv = $2('#pv');
  let pctx = pv.getContext('2d');
  root.querySelectorAll('[data-e]').forEach(
    (b2) =>
      (b2.onclick = () => {
        getActive()?.resetSnap();
        setConfig({
          effect: b2.dataset.e,
        });
      }),
  );
  $2('#snap').addEventListener('click', () => getActive()?.toggleSnap());
  $2('#live').onchange = (e2) =>
    setConfig({
      eraseLive: e2.target.checked,
    });
  $2('#grow').oninput = (e2) =>
    setConfig({
      grow: Number(e2.target.value),
    });
  $2('#min').addEventListener('click', () =>
    setConfig({
      collapsed: true,
    }),
  );
  mini.addEventListener('click', () =>
    setConfig({
      collapsed: false,
    }),
  );
  $2('#plate').addEventListener('click', () => {
    let s2 = getActive();
    if (s2) {
      if (s2.state.plate === 'countdown' || s2.state.plate === 'capturing') {
        s2.cancelPlate();
      } else {
        s2.takePlate(5);
      }
    }
  });
  function render() {
    let c2 = getConfig();
    let s2 = getActive();
    box.classList.toggle('hide', c2.collapsed);
    mini.classList.toggle('hide', !c2.collapsed);
    root
      .querySelectorAll('[data-e]')
      .forEach((b2) => b2.classList.toggle('on', b2.dataset.e === c2.effect));
    $2('#live').checked = c2.eraseLive;
    $2('#grow').value = String(c2.grow);
    let text = 'No camera in use yet.';
    let cls = '';
    if (s2) {
      let x2 = s2.state;
      cls = x2.status === 'error' ? 'err' : x2.covered ? 'cov' : 'live';
      if (x2.snap === 'vanish') {
        text = 'Vanishing…';
      } else if (x2.snap === 'appear') {
        text = 'Appearing…';
      } else if (x2.snap === 'gone') {
        text = 'Gone. Stranger sees the empty room.';
      } else if (x2.snapMsg) {
        text = x2.snapMsg;
      } else if (x2.plate === 'countdown') {
        text = `Step out of frame\u2026 ${x2.countdown}`;
      } else if (x2.plate === 'capturing') {
        text = 'Hold still, capturing the room…';
      } else if (x2.plate === 'computing') {
        text = 'Building the room photo…';
      } else if (x2.plate === 'failed') {
        text = x2.plateMsg;
      } else if (x2.status === 'error') {
        text = `Camera error: ${x2.why}. Stranger sees the cover.`;
      } else if (x2.moved && c2.effect === 'erase') {
        text = 'Camera moved. Retake the room photo.';
      } else if (x2.covered) {
        text = `Stranger sees the cover (${x2.why}).`;
      } else {
        text =
          c2.effect === 'none'
            ? 'Live. Stranger sees you.'
            : c2.effect === 'erase'
              ? 'Live. You are erased.'
              : '';
      }
      $2('#snap').textContent =
        x2.snap === 'idle' ? 'Snap (vanish)' : x2.snap === 'gone' ? 'Appear' : 'Reverse';
      $2('#plate').textContent =
        x2.plate === 'countdown' || x2.plate === 'capturing'
          ? 'Cancel'
          : x2.plate === 'ready'
            ? 'Retake room photo'
            : 'Take room photo';
    }
    ttl.className = cls;
    st2.textContent = text;
    if (s2 && !c2.collapsed) {
      try {
        pctx.drawImage(document.getElementById('vanish-canvas-' + s2.d.id) ?? pv, 0, 0, 160, 90);
      } catch {}
    }
  }
  onConfig(render);
  setInterval(render, 250);
  render();
  return {
    show: () => {
      if (!host.isConnected) {
        document.documentElement.appendChild(host);
      }
    },
  };
}

export { createPanel };
