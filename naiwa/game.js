/* ============================================================
 *  合成大奶娃 · Suika Game
 *  纯原生 HTML + CSS + JavaScript，无任何依赖。
 *
 *  物理：PBD（位置约束求解）—— 3 个子步 × 6 次迭代，
 *        静止堆叠稳定，不抖动。
 *  玩法：相同水果接触即合成高一级水果；顶到警戒线超时判负。
 * ============================================================ */
(function () {
  'use strict';

  /* ---------------------------------------------------------
   *  常量
   * ------------------------------------------------------- */

  const W = 420;             // 逻辑宽度
  const H = 700;             // 逻辑高度
  const WALL = 10;           // 左右墙厚
  const DROP_Y = 74;         // 待投放水果的高度
  const DANGER_Y = 142;      // 警戒线

  const GRAVITY   = 2600;    // px/s²
  const SUBSTEPS  = 3;       // 每帧物理子步
  const ITER      = 6;       // 每个子步的约束迭代次数
  const DROP_MS   = 360;     // 两次投放的最小间隔
  const OVER_LIMIT = 1.5;    // 越线持续多少秒判负
  const REST_SPEED = 140;    // 线上方且速度低于它才算“卡住”（被弹飞路过的不算）
  const REST_SPEED2 = REST_SPEED * REST_SPEED;

  const MAX_TIER  = 10;      // 最大那只（神奶蛙）的索引
  const LAUGH_TIER = 9;      // 奶蛙 v10 的索引：合成出它时播放专属笑声（assets/audio/v10-laugh.*）
  const MAX_BONUS = 500;     // 两只神奶蛙相撞的奖励分
                             // （原来是 100 —— 合出全游戏最难的东西只给 100 分，太寒酸；
                             //  而且它同时清掉两块最大的水果、相当于救一条命，值这个价）
  const MAX_MERGE_GIVES_REVIVE = true;  // 两只神奶蛙一起炸掉时，额外送一枚复活币
  const FREEZE_MS = 130;     // 清场时的定格，让这一下有重量
  const REVIVE_STEP = 3000;  // 每累计多少分，发一枚复活币（新卡强度上调后同步拉高）

  /* —— 肉鸽增强卡牌 ——
     第 k 张卡在 20k(k+3) 分时发放：80, 200, 360, 560, 800, 1080, 1400 ...
     每张卡的数值都存在 state 里（常量只当默认值），重开时全部清零。 */
  const SKIP_BONUS = 80;     // 三选一选择「跳过」时补的分数

  /* —— 连击 / 必杀 —— */
  const COMBO_WINDOW = 1.4;  // 连击窗口（秒）：每次合成重置
  const COMBO_STEP   = 0.12; // 每层连击加成（余韵可提到 0.18）
  const COMBO_CAP    = 8;    // 连击加成最多按 8 层算
  const ULT_MAX      = 100;  // 必杀能量上限
  const ULT_TIME     = 8;    // 奶蛙风暴持续秒数
  const ULT_GAIN     = 0.25; // 风暴期间合成分数加成（超载后 0.5）
  const MERGE_PAD = 0.8;     // 合成判定的接触容差（px）

  /* —— Q 弹手感 —— */
  const RESTITUTION      = 0.38;  // 球与球之间的弹性
  const WALL_RESTITUTION = 0.45;  // 撞墙 / 撞地面的弹性
  const REST_THRESHOLD   = 55;    // 撞击速度低于此值不反弹（保证堆叠稳、不抖）
  const FRICTION         = 0.955; // 接触时的切向摩擦（每个子步）
  const SQUASH_DECAY     = 9;     // 挤压回弹速度
  const SQUASH_MAX       = 0.30;  // 最大挤压变形

  /* 奶蛙链：索引越大越大
     file : assets/naiwa/ 下的贴图（由 tools/normalize_assets.py 统一生成）
     c1/c2: 贴图缺失时的程序化水果配色
     pc1/pc2: 粒子/汁水的颜色（取自贴图主体平均色） */
  const ASSET_FILL = 0.92;   // 贴图里主体占画布长边的比例，与生成脚本保持一致

  const FRUITS = [
    { name: '奶蛙 v1',   r: 17,  c1: '#c084f5', c2: '#7a3fb0', line: 'rgba(74,26,120,.35)',
      file: 'assets/naiwa/naiwa-v1.webp',   pc1: '#e9c466', pc2: '#b8903a' },
    { name: '奶蛙 v2',   r: 23,  c1: '#ff8a99', c2: '#c62346', line: 'rgba(120,10,40,.35)',
      file: 'assets/naiwa/naiwa-v2.webp',   pc1: '#ffe684', pc2: '#d8b44f' },
    { name: '奶蛙 v3',   r: 31,  c1: '#ffc06a', c2: '#e0741a', line: 'rgba(140,62,0,.32)',
      file: 'assets/naiwa/naiwa-v3.webp',   pc1: '#fdd865', pc2: '#cfa63f' },
    { name: '奶蛙 v4',   r: 39,  c1: '#fff285', c2: '#e0b000', line: 'rgba(140,110,0,.32)',
      file: 'assets/naiwa/naiwa-v4.webp',   pc1: '#f6cd63', pc2: '#c9a040' },
    { name: '奶蛙 v5', r: 48,  c1: '#b9e05a', c2: '#5d8c1c', line: 'rgba(60,90,10,.32)',
      file: 'assets/naiwa/naiwa-v5.webp',   pc1: '#c4a559', pc2: '#94793c' },
    { name: '奶蛙 v6',   r: 58,  c1: '#ff8a66', c2: '#c62f28', line: 'rgba(120,20,10,.32)',
      file: 'assets/naiwa/naiwa-v6.webp',   pc1: '#fbd75a', pc2: '#cba63c' },
    { name: '奶蛙 v7',   r: 69,  c1: '#ffd0d0', c2: '#ea7f93', line: 'rgba(160,60,80,.3)',
      file: 'assets/naiwa/naiwa-v7.webp',   pc1: '#f7c45a', pc2: '#c99a3e' },
    { name: '奶蛙 v8',   r: 81,  c1: '#ffe07a', c2: '#c88a12', line: 'rgba(130,80,0,.32)',
      file: 'assets/naiwa/naiwa-v8.webp',   pc1: '#ffd37b', pc2: '#d1a252' },
    { name: '奶蛙 v9',   r: 94,  c1: '#f0e2c6', c2: '#9b7b4f', line: 'rgba(90,64,32,.35)',
      file: 'assets/naiwa/naiwa-v9.webp',   pc1: '#ffd771', pc2: '#d3a94e' },
    { name: '奶蛙 v10', r: 108, c1: '#ff9d78', c2: '#c23a2c', line: 'rgba(120,24,16,.32)',
      file: 'assets/naiwa/naiwa-v10.webp',  pc1: '#ccab68', pc2: '#9c8047' },
    { name: '神奶蛙', r: 124, c1: '#7ce878', c2: '#1c8a33', line: 'rgba(12,70,24,.4)',
      file: 'assets/naiwa/naiwa-god.webp',  pc1: '#eece9b', pc2: '#c0a271' }
  ];

  /* 合成出 tier 的得分（三角数） */
  const MERGE_SCORE = [0, 1, 3, 6, 10, 15, 21, 28, 36, 45, 55];

  /* 新水果的掉落权重（越小越常见） */
  const SPAWN_TIERS = [0, 1, 2, 3, 4];
  const SPAWN_WEIGHTS = [0.28, 0.24, 0.20, 0.16, 0.12];

  const BEST_KEY = 'danaiwa.best.v1';
  const MUTE_KEY = 'danaiwa.mute.v1';       /* 旧版静音开关，仅用于兼容读取 */
  const VOLUME_KEY = 'danaiwa.volume.v1';   /* 音效音量 0–1 */
  const DEFAULT_VOLUME = 0.8;               /* 默认音量（首次进站 / 没拖过滑条时） */

  /* ---------------------------------------------------------
   *  DOM
   * ------------------------------------------------------- */

  const canvas    = document.getElementById('game');
  const ctx       = canvas.getContext('2d');
  const stage     = document.getElementById('stage');
  const scoreEl   = document.getElementById('score');
  const bestEl    = document.getElementById('best');
  const finalScoreEl = document.getElementById('finalScore');
  const finalBestEl  = document.getElementById('finalBest');
  const nextCanvas = document.getElementById('next');
  const nextCtx    = nextCanvas.getContext('2d');
  const settingsBtn   = document.getElementById('settingsBtn');
  const settingsModal = document.getElementById('settingsModal');
  const volumeRange   = document.getElementById('volumeRange');
  const volumeValue   = document.getElementById('volumeValue');
  const resetBtn   = document.getElementById('resetBtn');
  const restartBtn = document.getElementById('restartBtn');
  const overlayEl     = document.getElementById('overlay');
  const revivePromptEl = document.getElementById('revivePrompt');
  const overPanelEl    = document.getElementById('overPanel');
  const reviveScoreEl  = document.getElementById('reviveScore');
  const reviveLeftEl   = document.getElementById('reviveLeft');
  const reviveBtn      = document.getElementById('reviveBtn');
  const giveUpBtn      = document.getElementById('giveUpBtn');
  const reviveBadge    = document.getElementById('reviveBadge');
  const reviveCountEl  = document.getElementById('reviveCount');

  /* 增强卡牌相关 DOM */
  const cardModal     = document.getElementById('cardModal');
  const cardSub       = document.getElementById('cardSub');
  const cardBtns      = Array.prototype.slice.call(document.querySelectorAll('#cardModal .buff-card'));
  const cardSkipBtn   = document.getElementById('cardSkipBtn');
  const cardGrid      = document.getElementById('buffCards');
  const buffBox       = document.getElementById('buffBox');
  const buffChips     = document.getElementById('buffChips');
  const overBuffs     = document.getElementById('overBuffs');
  const overBuffChips = document.getElementById('overBuffChips');
  const buffToast     = document.getElementById('buffToast');
  const buffToastName = document.getElementById('buffToastName');
  const buffToastDesc = document.getElementById('buffToastDesc');
  const shieldBadge   = document.getElementById('shieldBadge');
  const shieldCountEl = document.getElementById('shieldCount');
  const critBadge     = document.getElementById('critBadge');
  const critCountEl   = document.getElementById('critCount');
  const comboBadge    = document.getElementById('comboBadge');
  const comboCountEl  = document.getElementById('comboCount');
  const ultBtn        = document.getElementById('ultBtn');
  const ultLabel      = document.getElementById('ultLabel');
  const cardRerollBtn = document.getElementById('cardRerollBtn');
  const cardBanBtn    = document.getElementById('cardBanBtn');
  const cardNote      = document.getElementById('cardNote');

  /* ---------------------------------------------------------
   *  工具
   * ------------------------------------------------------- */

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const rand  = (a, b) => a + Math.random() * (b - a);

  /* 「下一个」是否允许和当前这颗相同。
     允许的话有约 22% 概率两边显示同一张图，看起来像“下一个显示的是当前这个”，
     所以默认避开；想恢复成完全随机就把它改成 false */
  const AVOID_REPEAT = true;

  /* 当前掉落表：按 state.dropFloor 剔掉低阶（重装空投），并重新归一化 */
  function spawnTable() {
    const tiers = [];
    const weights = [];
    let sum = 0;
    for (let i = 0; i < SPAWN_TIERS.length; i++) {
      const t = SPAWN_TIERS[i];
      if (t < state.dropFloor) continue;
      const w = (state.spawnHigh && t >= 3) ? SPAWN_WEIGHTS[i] * 2 : SPAWN_WEIGHTS[i];
      tiers.push(t);
      weights.push(w);
      sum += w;
    }
    if (!tiers.length) {
      const last = SPAWN_TIERS[SPAWN_TIERS.length - 1];
      return { tiers: [last], weights: [1], sum: 1 };
    }
    return { tiers: tiers, weights: weights, sum: sum };
  }

  function rollSpawnTier() {
    const tb = spawnTable();
    let r = Math.random() * tb.sum, acc = 0;
    for (let i = 0; i < tb.tiers.length; i++) {
      acc += tb.weights[i];
      if (r <= acc) return tb.tiers[i];
    }
    return tb.tiers[tb.tiers.length - 1];
  }

  function pickSpawnTier(avoid) {
    /* 镜像掉落：22% 概率「下一个」直接复制当前这枚 */
    if (state.mirrorChance > 0 && avoid !== undefined && Math.random() < state.mirrorChance) {
      return avoid;
    }
    if (!AVOID_REPEAT || avoid === undefined) return rollSpawnTier();
    for (let i = 0; i < 6; i++) {
      const t = rollSpawnTier();
      if (t !== avoid) return t;
    }
    return rollSpawnTier();     // 兜底：万一连撞 6 次就认了
  }

  /* ---------------------------------------------------------
   *  音效（WebAudio；v10 笑声是外部录音，fetch + decodeAudioData 后走同一套 WebAudio）
   * ------------------------------------------------------- */

  const Sound = {
    ctx: null,
    master: null,
    v10Buffer: null,      /* 解码后的 v10 笑声（AudioBuffer），只通过 WebAudio 播放 */
    v10Loading: null,     /* 正在加载 / 解码的 Promise，避免重复请求 */
    v10Src: null,         /* 正在播放的 AudioBufferSourceNode（重开 / 切后台时停掉） */
    v10Queued: false,     /* 解码还没完成就合出了 v10：解码完成后补放一次 */
    unlocked: false,      /* 是否已用静音 buffer 完成过 iOS 首次音频解锁 */
    volume: (() => {
      const raw = localStorage.getItem(VOLUME_KEY);
      if (raw !== null) {
        const n = parseFloat(raw);
        if (isFinite(n)) return Math.max(0, Math.min(1, n));
      }
      /* 兼容旧版静音开关：之前静音的用户升级后默认音量为 0，可拖滑条恢复 */
      return localStorage.getItem(MUTE_KEY) === '1' ? 0 : DEFAULT_VOLUME;
    })(),

    ensure() {
      if (this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { this.ctx = new AC(); } catch (e) { this.ctx = null; }
      return this.ctx;
    },

    /* 音频解锁（iOS Safari / 移动端）：
       · AudioContext 改成「第一次真实手势时才创建」：以前 reset() 在页面加载时就 new 了一个，
         iOS 上这种预创建的上下文会被锁在 suspended，之后在 touchstart 里 resume() 实测不生效
         （点棋盘没声，只有点按钮产生 click 才响）；而在手势回调里直接 new AudioContext()
         才会一创建就是 running。
       · 解锁时播一帧静音 buffer，把 iOS 的音频通道彻底打开；之后脚本在合成瞬间自动触发的
         音效（非手势）也能出声。
       · 只有上下文真的 running 才记 unlocked，没成功就等下一次手势继续重试。 */
    unlock() {
      const c = this.ensure();
      if (!c) return;
      let p = null;
      if (c.state !== 'running' && c.resume) {
        try { p = c.resume(); } catch (e) { p = null; }
      }
      if (!this.unlocked) {
        try {
          const src = c.createBufferSource();
          src.buffer = c.createBuffer(1, 1, 22050);
          src.connect(c.destination);
          src.start(0);
        } catch (e) { /* 忽略 */ }
      }
      if (c.state === 'running') { this.unlocked = true; return; }
      if (p && p.then) {
        p.then(() => { if (c.state === 'running') this.unlocked = true; }, () => {});
      }
    },

    /* 主音量节点：所有音效先汇到这里，再到扬声器 */
    masterGain(c) {
      if (this.master && this.master.context === c) return this.master;
      const g = c.createGain();
      g.gain.value = this.volume;
      g.connect(c.destination);
      this.master = g;
      return g;
    },

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      const c = this.ctx;
      if (!c) return;
      const g = this.masterGain(c);
      g.gain.setTargetAtTime(this.volume, c.currentTime, 0.01);
    },

    /* —— 奶蛙 v10 专属音效（assets/audio/v10-laugh.*，奶龙捧腹大笑）——
       不用 <audio>，而是把录音 fetch 下来 decodeAudioData 成 AudioBuffer，合成出 v10 时
       才新建一个 AudioBufferSourceNode 送进 masterGain。原因：iOS Safari 下用「静音
       play() → 暂停 → 解除静音」解锁 <audio> 时，play() 的 promise 要等解码管线真正起播
       才 resolve，慢设备（如 iPhone 11）上回调会晚几百毫秒，暂停/解除静音的时机对不上，
       就会在解锁那一瞬间漏出声音，或暂停没生效、过一会儿自己响起来。
       走 WebAudio 则完全不存在隐藏播放：不合成出 v10 就不会有任何声音，音量也天然跟着
       masterGain（设置里的主音量）走。 */
    loadV10() {
      if (this.v10Buffer || this.v10Loading) return;
      const c = this.ctx;
      if (!c || typeof fetch !== 'function') return;
      const urls = ['assets/audio/v10-laugh.m4a', 'assets/audio/v10-laugh.mp3'];
      const decode = (ab) => new Promise((resolve, reject) => {
        let settled = false;
        const ok = (b) => { if (!settled) { settled = true; resolve(b); } };
        const bad = (e) => { if (!settled) { settled = true; reject(e); } };
        try {
          const p = c.decodeAudioData(ab, ok, bad);
          if (p && typeof p.then === 'function') p.then(ok, bad);
        } catch (e) { bad(e); }
      });
      const tryLoad = (i) => {
        if (i >= urls.length) return Promise.resolve(null);
        return fetch(urls[i])
          .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
          .then(decode)
          .catch(() => tryLoad(i + 1));
      };
      this.v10Loading = tryLoad(0).then((buf) => {
        this.v10Loading = null;
        if (!buf) { this.v10Queued = false; return; }
        this.v10Buffer = buf;
        if (this.v10Queued) { this.v10Queued = false; this.v10(); }   /* 解码完成前就合出了 v10：补放 */
      }, () => { this.v10Loading = null; this.v10Queued = false; });
    },

    v10() {
      if (this.volume <= 0) return;
      const c = this.ensure();
      if (!c) return;
      this.unlock();
      if (!this.v10Buffer) { this.v10Queued = true; this.loadV10(); return; }   /* 还没解码好：解码完成后补放一次 */
      try {
        if (this.v10Src) { try { this.v10Src.stop(); } catch (e) { /* 已结束 */ } }
        const src = c.createBufferSource();
        src.buffer = this.v10Buffer;
        src.connect(this.masterGain(c));
        src.onended = () => { if (this.v10Src === src) this.v10Src = null; };
        src.start(0);
        this.v10Src = src;
      } catch (e) { /* 忽略 */ }
    },

    stopV10() {
      this.v10Queued = false;
      const src = this.v10Src;
      if (!src) return;
      this.v10Src = null;
      try { src.stop(); } catch (e) { /* 已结束 */ }
    },

    tone(freq, freq2, dur, vol, type) {
      if (this.volume <= 0) return;
      this.unlock();                 /* 确保 AudioContext 已恢复（iOS 首次需要在手势里 resume） */
      const c = this.ctx;
      if (!c) return;
      const t = c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      if (freq2 && freq2 !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq2), t + dur);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.masterGain(c));
      osc.start(t);
      osc.stop(t + dur + 0.02);
    },

    merge(tier, combo) {
      const pitch = 1 + Math.min(Math.max((combo || 1) - 1, 0), 9) * 0.045;
      const base = 240 * Math.pow(1.1225, tier * 2) * pitch;
      this.tone(base, base * 1.7, 0.2, 0.16, 'sine');
      this.tone(base * 2, base * 3, 0.12, 0.06, 'triangle');
    },

    drop()   { this.tone(180, 120, 0.08, 0.05, 'sine'); },
    over()   { this.tone(420, 90, 0.7, 0.16, 'sawtooth'); },
    bonus()  { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, f, 0.22, 0.12, 'triangle'), i * 90)); },
    card()   { this.tone(660, 880, 0.16, 0.10, 'triangle'); setTimeout(() => this.tone(990, 990, 0.14, 0.08, 'triangle'), 90); }
  };

  /* 手机上的轻微震动反馈（音量为 0 时关闭；不支持的浏览器自动忽略） */
  function haptic(ms) {
    if (Sound.volume <= 0) return;
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (e) { /* 忽略 */ }
    }
  }

  /* ---------------------------------------------------------
   *  按钮触觉反馈
   *  · Android 等支持 navigator.vibrate 的浏览器：点任意按钮轻震。
   *  · iOS Safari 没有 vibrate；给每个 <button> 盖一层透明原生 switch，
   *    真实点按松手时触发 Taptic Engine
   *    （iOS 17.4+ 支持；iOS 26.5+ 脚本模拟点击无效，必须真实手指点按）。
   *    点中覆盖层后把这次点击转交给原按钮，保证按钮功能只触发一次。
   * ------------------------------------------------------- */

  const IS_IOS = /iP(hone|ad|od)/.test((navigator.platform || '') + ' ' + (navigator.userAgent || '')) ||
                 (/Macintosh/.test(navigator.userAgent || '') && navigator.maxTouchPoints > 1);

  function setupButtonHaptics() {
    if (IS_IOS) {
      let seq = 0;
      document.querySelectorAll('button').forEach((btn) => {
        if (btn.querySelector('.ios-haptic-pad')) return;
        const id = 'ios-haptic-' + (++seq);
        /* 真机验证过的结构：<label for> 铺满按钮 + 里面是原生 switch。
           点中 label 或 switch 都会切换开关触发 Taptic；点击事件自然冒泡回按钮，
           不需要 stopPropagation，也不需要脚本模拟点击。 */
        const label = document.createElement('label');
        label.className = 'ios-haptic-pad';
        label.htmlFor = id;
        label.setAttribute('aria-hidden', 'true');

        const sw = document.createElement('input');
        sw.type = 'checkbox';
        sw.id = id;
        sw.setAttribute('switch', '');
        sw.setAttribute('role', 'none');
        sw.className = 'ios-haptic-switch';
        sw.tabIndex = -1;
        sw.setAttribute('aria-hidden', 'true');
        sw.autocomplete = 'off';

        label.appendChild(sw);
        btn.classList.add('ios-haptic-host');
        btn.appendChild(label);
      });
    }

    /* 支持 Vibration API 的设备：任意按钮点击轻震（iOS 没有 vibrate，自动跳过） */
    document.addEventListener('click', (e) => {
      const t = e.target;
      const btn = t && t.closest ? t.closest('button') : null;
      if (!btn || btn.disabled) return;
      if (navigator.vibrate) {
        try { navigator.vibrate(10); } catch (err) { /* 忽略 */ }
      }
    }, { passive: true });
  }

  /* ---------------------------------------------------------
   *  画布尺寸
   * ------------------------------------------------------- */

  const view = { scale: 1, dpr: 1 };

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width  = Math.max(1, Math.round(rect.width  * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    view.dpr = dpr;
    view.scale = (rect.width * dpr) / W;
  }

  /* ---------------------------------------------------------
   *  游戏状态
   * ------------------------------------------------------- */

  const state = {
    balls: [],
    particles: [],
    floats: [],
    score: 0,
    best: Number(localStorage.getItem(BEST_KEY) || 0),
    pending: 0,
    next: 0,
    ready: true,
    cooldown: 0,
    aimX: W / 2,
    over: false,
    flash: 0,
    revives: 0,        // 本局还剩几枚复活币（重开清零）
    reviveGiven: 0,    // 本局已经发放过几次（用来判断跨过新的门槛）
    freeze: 0,         // 命中定格剩余秒数

    /* —— 肉鸽增强卡牌（全部只在本局有效，reset 清零） —— */
    buffs: {},             // 卡牌 id -> 已叠层数
    cardsGiven: 0,         // 已按分数发放的卡牌数（含跳过）
    cardsOffered: 0,       // 已弹出的三选一序号（决定稀有度权重）
    pendingCards: 0,       // 等待弹出的卡牌数（一次得分可能跨过多个阈值）
    paused: false,         // 三选一弹窗打开中：整局冻结
    dropFloor: 0,          // 掉落池最低阶（重装空投）
    comboMul: 1,           // 合成分数倍率（连锁计分）
    greed: false,          // 贪婪契约：所有得分 ×1.5
    highTierBonus: false,  // 高阶溢价：合成 v6 及以上 +50%
    godBonus: MAX_BONUS,   // 双神奶蛙得分（神之眷顾）
    godReviveBonus: 0,     // 双神奶蛙额外复活币（神之眷顾）
    skipChance: 0,         // 越级合成概率
    mirrorChance: 0,       // 镜像掉落概率
    dangerY: DANGER_Y,     // 警戒线（冷静 / 贪婪会改它）
    overLimit: OVER_LIMIT, // 越线判负时长（耐压）
    dropMs: DROP_MS,       // 投放冷却（疾风）
    reviveStep: REVIVE_STEP, // 复活币门槛（复活折扣）
    noReviveGrant: false,  // 贪婪契约：不再发放复活币
    freeRevive: 0,         // 不屈：免费复活次数
    tidyCount: 0,          // 干净利落：每次选卡清掉几颗
    twinDrop: false,       // 双生掉落
    dropCount: 0,          // 本局投放次数
    airdropQueue: [],      // 选卡 / 双生掉落触发的延迟空投 [{ x, tier, t }]
    dangerPulseUntil: 0,   // 警戒线脉冲提示结束时刻（performance.now 毫秒）
    shake: 0,              // 震屏强度（1 → 0 衰减）
    critCharges: 0,        // 暴击：保留的必暴次数
    critChance: 0,         // 暴击：每次合成自发触发概率
    mergeFlat: 0,          // 每次合成额外加分（幸运金币）
    v8Bonus: 0,            // 合成奶蛙 v8 及以上额外加分（天降大奶蛙）
    tidyBonus: 0,          // 每次选卡清理时每颗额外加分（黑洞）
    megaRain: false,       // 奶蛙雨：每次选卡再落一颗 v4
    pickBonus: 0,          // 分红：每次选卡额外加分
    v6Bonus: 0,            // 合成奶蛙 v6 及以上额外加分（大进化）
    topBonus: 0,           // 合成奶蛙 v10 及以上额外加分（克隆）
    dice: false,           // 命运骰子：每次选卡再掷一次

    /* —— 连击 —— */
    combo: 0,
    comboTimer: 0,
    comboWindow: COMBO_WINDOW,
    comboStep: COMBO_STEP,
    chainBlast: false,     // 连锁反应：连击 ≥4 时每次合成清掉最小 1 颗 +12 分
    lastCardId: null,      // 回响：上一张选的卡

    /* —— 重抽 / 封禁 —— */
    rerollsLeft: 2,
    bansLeft: 1,
    banned: {},            // 本局已被封禁的卡牌 id
    spawnHigh: false,      // 天选之人：v4/v5 权重翻倍
    rareReroll: false,     // 老千：重抽必出稀有及以上

    /* —— 必杀能量 —— */
    energy: 0,
    energyMul: 1,
    ultTier: 0,            // 0: 风暴 ×1.25；1: 超载后 ×1.5
    ultEcho: false,        // 余震
    ultTimer: 0,
    echoTimer: 0,
    echoPending: false,

    /* —— 特殊奶蛙 / 暴击 —— */
    critMult: 4,
    bombDrop: false,
    bombCount: 0,
    goldBonus: 0
  };

  /* ---------------------------------------------------------
   *  碰撞形状（按图片轮廓生成，不是圆形）
   *  assets/naiwa/parts.js 由 tools/build_parts.py 从贴图的 alpha 轮廓算出：
   *  parts = [[ox, oy, s], ...] 单位是「以 r 为 1」，rb = 碰撞包围圆半径。
   *  没有数据时退化成单个半径 r 的圆，和老版本行为一致。
   * ------------------------------------------------------- */

  const SHAPES = (typeof window !== 'undefined' && window.SUIKA_PARTS) || [];
  const UNIT_SHAPE = { rb: 1, parts: [[0, 0, 1]] };

  function shapeOf(tier) {
    const s = SHAPES[tier];
    if (s && s.parts && s.parts.length) return s;
    return UNIT_SHAPE;
  }

  /* 把局部小圆换算到世界坐标（跟着刚体一起旋转平移） */
  function syncParts(b) {
    const c = Math.cos(b.angle), s = Math.sin(b.angle);
    const parts = b.parts, r = b.r;
    const wx = b.wx, wy = b.wy, ws = b.ws;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const ox = p[0] * r, oy = p[1] * r;
      wx[i] = b.x + ox * c - oy * s;
      wy[i] = b.y + ox * s + oy * c;
      ws[i] = p[2] * r;
    }
  }

  function makeBall(x, y, tier, vx, vy) {
    loadSprite(tier);          /* 分级加载：真出现这个等级就立刻补拉它的贴图（已加载 / 在拉则无操作） */
    const r = FRUITS[tier].r;
    const m = r * r;
    const sh = shapeOf(tier);
    const n = sh.parts.length;
    const ball = {
      x, y, vx: vx || 0, vy: vy || 0,
      px: x, py: y,
      r, tier, angle: 0,
      mass: m, invMass: 1 / m,
      bornAt: performance.now(),
      overTime: 0,
      landed: false,
      dead: false,
      contacts: 0,
      pvx: 0, pvy: 0,          // 本子步求解前的速度（用于弹性冲量）
      sq: 0, sqA: 0,           // 挤压变形量 / 变形轴角度
      parts: sh.parts,
      rb: sh.rb * r,           // 包围圆半径（粗筛用）
      wx: new Float32Array(n), // 世界坐标下的子圆
      wy: new Float32Array(n),
      ws: new Float32Array(n)
    };
    syncParts(ball);
    return ball;
  }

  /* ---------------------------------------------------------
   *  物理
   * ------------------------------------------------------- */

  function stepPhysics(dt) {
    const balls = state.balls;
    const merges = [];
    const contacts = [];      // 本子步的接触列表，用于弹性冲量

    /* --- 积分 --- */
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      b.px = b.x;
      b.py = b.y;
      b.vy += GRAVITY * dt;
      b.pvx = b.vx;           // 求解前速度：弹性冲量用它来算，避免被约束“吃掉”
      b.pvy = b.vy;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.contacts = 0;
      syncParts(b);
    }

    /* --- 约束求解 --- */
    for (let it = 0; it < ITER; it++) {

      /* 墙 & 地面：每个子圆各自贴墙，推力累加到刚体中心上（一次到位） */
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (b.dead) continue;
        let pushL = 0, pushR = 0, pushFloor = 0, pushCeil = 0;
        const n = b.parts.length;
        for (let k = 0; k < n; k++) {
          const x = b.wx[k], y = b.wy[k], rr = b.ws[k];
          const l = WALL - (x - rr);
          if (l > pushL) pushL = l;
          const rgt = (x + rr) - (W - WALL);
          if (rgt > pushR) pushR = rgt;
          const dn = (y + rr) - (H - WALL);
          if (dn > pushFloor) pushFloor = dn;
          const up = -(y - rr);
          if (up > pushCeil) pushCeil = up;
        }
        if (pushL || pushR || pushFloor || pushCeil) {
          b.x += pushL - pushR;
          b.y += pushCeil - pushFloor;
          b.contacts++;
          if (it === 0) {
            if (pushL)     contacts.push({ ball: b, nx: 1,  ny: 0 });
            if (pushR)     contacts.push({ ball: b, nx: -1, ny: 0 });
            if (pushFloor) contacts.push({ ball: b, nx: 0,  ny: -1 });
            if (pushCeil)  contacts.push({ ball: b, nx: 0,  ny: 1 });
          }
          syncParts(b);
        }
      }

      /* 球球：子圆两两求交，取“最接近/最深”的那一对做修正 */
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (a.dead) continue;
        for (let j = i + 1; j < balls.length; j++) {
          const b = balls[j];
          if (b.dead || a.dead) continue;

          /* 包围圆粗筛 */
          const cdx = b.x - a.x, cdy = b.y - a.y;
          const rbSum = a.rb + b.rb;
          if (cdx * cdx + cdy * cdy >= rbSum * rbSum) continue;

          const pa = a.parts.length, pb = b.parts.length;
          const brb = b.rb, arb = a.rb;
          let minGap = 1e9, bnx = 0, bny = 0;

          for (let m = 0; m < pa; m++) {
            const ax = a.wx[m], ay = a.wy[m], ar = a.ws[m];
            /* 小圆离对方中心太远就整组跳过 */
            const ddx = b.x - ax, ddy = b.y - ay;
            const far = brb + ar;
            if (ddx * ddx + ddy * ddy >= far * far) continue;

            for (let k = 0; k < pb; k++) {
              const bx = b.wx[k], by = b.wy[k], br = b.ws[k];
              const dx = bx - ax, dy = by - ay;
              const sum = ar + br;
              const d2 = dx * dx + dy * dy;
              if (d2 >= sum * sum) continue;
              const d = Math.sqrt(d2);
              const gap = d - sum;
              if (gap < minGap) {
                minGap = gap;
                if (d < 1e-4) { bnx = 1; bny = 0; }
                else { bnx = dx / d; bny = dy / d; }
              }
            }
          }

          if (minGap > MERGE_PAD || minGap === 1e9) continue;

          if (a.tier === b.tier && it === 0 && a.kind !== 'bomb' && b.kind !== 'bomb') {
            a.dead = true;
            b.dead = true;
            merges.push([a, b]);
            continue;
          }

          if (minGap >= 0) continue;            // 只是挨着，不用推开
          if (it === 0) contacts.push({ a: a, b: b, nx: bnx, ny: bny });
          const corr = Math.min(-minGap - 0.05, 4) * 0.9;
          if (corr <= 0) continue;
          const invSum = a.invMass + b.invMass;
          const wa = a.invMass / invSum;
          const wb = b.invMass / invSum;

          a.x -= bnx * corr * wa;  a.y -= bny * corr * wa;
          b.x += bnx * corr * wb;  b.y += bny * corr * wb;

          a.contacts++;
          b.contacts++;
          syncParts(a);
          syncParts(b);
        }
      }
    }

    /* --- 收尾墙约束：球球分离可能把水果顶出墙外，最后再夹一次 --- */
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.dead) continue;
      let pushL = 0, pushR = 0, pushFloor = 0, pushCeil = 0;
      for (let k = 0; k < b.parts.length; k++) {
        const x = b.wx[k], y = b.wy[k], rr = b.ws[k];
        const l = WALL - (x - rr);         if (l > pushL) pushL = l;
        const rgt = (x + rr) - (W - WALL); if (rgt > pushR) pushR = rgt;
        const dn = (y + rr) - (H - WALL);  if (dn > pushFloor) pushFloor = dn;
        const up = -(y - rr);              if (up > pushCeil) pushCeil = up;
      }
      if (pushL || pushR || pushFloor || pushCeil) {
        b.x += pushL - pushR;
        b.y += pushCeil - pushFloor;
        b.contacts++;
        syncParts(b);
      }
    }

    /* --- 由位置差反推速度（PBD）+ 摩擦 + 滚动 --- */
    const invDt = 1 / dt;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b.dead) continue;

      const dx = b.x - b.px;
      const dy = b.y - b.py;

      let vx = dx * invDt;
      let vy = dy * invDt;

      if (b.contacts > 0) vx *= FRICTION;   // 接触时的切向摩擦
      if (b.sq > 0) b.sq = Math.max(0, b.sq - b.sq * SQUASH_DECAY * dt);

      b.vx = vx;
      b.vy = vy;
      b.angle += dx / b.r * 0.85;           // 视觉滚动

      if (!b.landed) {
        if (b.contacts > 0 || performance.now() - b.bornAt > 900) b.landed = true;
      }
    }

    /* --- 弹性冲量 ---
       位置约束已经把法向速度吃掉了一部分，这里直接把法向相对速度“改写”成
       e × 碰撞前速度，这样回弹量只由 e 决定，不受子步/迭代次数影响。
       撞击速度低于阈值时完全不弹，保证堆叠静止时不抖。 */
    for (let k = 0; k < contacts.length; k++) {
      const ct = contacts[k];

      if (ct.ball) {
        /* 撞墙 / 撞地面 */
        const b = ct.ball;
        if (b.dead) continue;
        const vnPre = b.pvx * ct.nx + b.pvy * ct.ny;      // <0 表示还在往墙里钻
        if (vnPre < -REST_THRESHOLD) {
          const vnPost = b.vx * ct.nx + b.vy * ct.ny;
          const target = -WALL_RESTITUTION * vnPre;       // 期望的分离速度
          const j = target - vnPost;
          if (j > 0) {
            b.vx += j * ct.nx;
            b.vy += j * ct.ny;
            squash(b, ct.nx, ct.ny, -vnPre);
          }
        }
      } else {
        /* 球与球 */
        const a = ct.a, b = ct.b;
        if (a.dead || b.dead) continue;
        const nx = ct.nx, ny = ct.ny;                     // a → b
        const vnPre = (a.pvx - b.pvx) * nx + (a.pvy - b.pvy) * ny;   // >0 表示相互靠近
        if (vnPre > REST_THRESHOLD) {
          const vnPost = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          const target = -RESTITUTION * vnPre;
          const j = (vnPost - target) / (a.invMass + b.invMass);
          if (j > 0) {
            a.vx -= j * a.invMass * nx;  a.vy -= j * a.invMass * ny;
            b.vx += j * b.invMass * nx;  b.vy += j * b.invMass * ny;
            squash(a, -nx, -ny, vnPre);
            squash(b, nx, ny, vnPre);
          }
        }
      }
    }

    /* --- 处理合成 --- */
    if (merges.length) processMerges(merges);
  }

  /* 撞击挤压：沿撞击法线压扁、垂直方向拉伸，做出果冻感 */
  function squash(b, nx, ny, speed) {
    const k = Math.min(SQUASH_MAX, speed / 1500);
    if (k <= b.sq) return;
    b.sq = k;
    b.sqA = Math.atan2(ny, nx);
  }

  function processMerges(merges) {
    for (let k = 0; k < merges.length; k++) {
      const a = merges[k][0];
      const b = merges[k][1];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const tier = a.tier;

      if (tier >= MAX_TIER) {
        /* 两只神奶蛙 → 一起炸掉，拿一大笔奖励分（外加复活币；神之眷顾会加成）。
           注意：它同时清掉了两块最大的水果，是后期唯一的泄压阀，不能取消。
           分数的飘字不用 addScore 那个普通的，下面单独给了「大字」。 */
        bumpCombo();
        addEnergy(20);
        const gain = addScore(state.godBonus);
        burst(mx, my, MAX_TIER, 90, 560);
        burst(mx, my, MAX_TIER - 2, 42, 340);
        Sound.bonus();
        haptic(70);
        state.flash = 1.4;                    // 比普通合成更亮的全屏闪
        state.shake = Math.max(state.shake, 0.9);
        state.freeze = FREEZE_MS / 1000;      // 定格一下，让这一下有重量
        state.floats.push({ x: mx, y: my - 74, text: '两个神奶蛙 💥', life: 1.6 });
        state.floats.push({ x: mx, y: my - 16, text: '+' + gain, life: 2.2, big: true });
        if (MAX_MERGE_GIVES_REVIVE && !state.noReviveGrant) {
          state.revives += 1 + state.godReviveBonus;
          paintRevives(true);
        }
      } else {
        let nt = tier + 1;
        let baseGain = MERGE_SCORE[nt];
        /* 越级合成：12% 概率直接跳一级，分数按两级合计 */
        if (state.skipChance > 0 && nt < MAX_TIER && Math.random() < state.skipChance) {
          nt = tier + 2;
          baseGain = MERGE_SCORE[tier + 1] + MERGE_SCORE[nt];
        }
        /* 金奶蛙：参与合成额外加分（合成后变成普通奶蛙） */
        const golden = a.kind === 'golden' || b.kind === 'golden';
        if (golden) baseGain += state.goldBonus;
        /* 高阶溢价：合成出 v6 及以上再 +50% */
        if (state.highTierBonus && nt >= 5) baseGain *= 1.5;   // 奶蛙 v6 = 索引 5
        /* 幸运金币 / 天降大奶蛙：固定加分 */
        baseGain += state.mergeFlat;
        if (nt >= 5) baseGain += state.v6Bonus;                // 奶蛙 v6 = 索引 5
        if (nt >= 7) baseGain += state.v8Bonus;                // 奶蛙 v8 = 索引 7
        if (nt >= 9) baseGain += state.topBonus;               // 奶蛙 v10 = 索引 9

        /* 连击：本次合成就吃新层数的倍率（第一次合成为 ×1） */
        bumpCombo();
        baseGain *= comboMult();
        /* 必杀风暴 / 余震乘区 */
        if (state.ultTimer > 0) baseGain *= (state.ultTier ? 1.5 : 1.25);
        if (state.echoTimer > 0) baseGain *= 1.5;

        /* 暴击：优先消耗保留的必暴次数，否则按概率自发触发 */
        let crit = false;
        if (state.critCharges > 0) {
          state.critCharges--;
          crit = true;
          paintCrit(false);
        } else if (state.critChance > 0 && Math.random() < state.critChance) {
          crit = true;
        }
        if (crit) baseGain *= state.critMult;

        const nb = makeBall(mx, my, nt, (a.vx + b.vx) * 0.5, (a.vy + b.vy) * 0.5 - 60);
        /* 贴着墙合成时，新水果更大，先夹回场地内，避免瞬间穿墙 */
        nb.x = clamp(nb.x, WALL + nb.r, W - WALL - nb.r);
        nb.y = Math.min(nb.y, H - WALL - nb.r);
        nb.px = nb.x;
        nb.py = nb.y;
        nb.landed = true;
        nb.popAt = performance.now();
        state.balls.push(nb);

        addScore(baseGain, mx, my);
        burst(mx, my, nt, 8 + nt * 2, 140 + nt * 22);
        if (golden) {
          state.flash = Math.max(state.flash, 0.55);
          state.shake = Math.max(state.shake, 0.45);
          burst(mx, my, 4, 16, 300);
        }
        Sound.merge(nt, state.combo);
        if (nt === LAUGH_TIER) Sound.v10();   /* 合成出奶蛙 v10：来一段奶龙捧腹大笑 */
        else if (nt >= 7) scheduleV10Load();  /* 已到 v8 / v9：离 v10 只差一两步，提前把笑声下下来 */
        haptic(6 + nt);
        if (crit) {
          state.shake = Math.max(state.shake, 0.85);
          state.flash = Math.max(state.flash, 0.9);
          state.floats.push({ x: mx, y: my - 66, text: '暴击 ×' + state.critMult + '!', life: 1.5, big: true });
          Sound.bonus();
        }
        /* 连锁反应：连击 ≥4 时每次合成再清掉场上最小 1 颗并 +12 分 */
        if (state.chainBlast && state.combo >= 4) clearSmallest(1, 12);
        addEnergy(1 + nt * 0.5);
        if (nt === MAX_TIER) state.flash = 1;
      }
    }

    /* 移除被合成的球 */
    const alive = [];
    for (let i = 0; i < state.balls.length; i++) {
      if (!state.balls[i].dead) alive.push(state.balls[i]);
    }
    state.balls = alive;
  }

  /* ---------------------------------------------------------
   *  特效 & 计分
   * ------------------------------------------------------- */

  function burst(x, y, tier, n, speed) {
    const f = FRUITS[Math.min(tier, MAX_TIER)];
    const c1 = f.pc1 || f.c1;
    const c2 = f.pc2 || f.c2;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = rand(speed * 0.25, speed);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 70,
        r: rand(2, 5.5),
        life: 1,
        decay: rand(1.3, 2.4),
        color: Math.random() < 0.5 ? c1 : c2
      });
    }
    if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
  }

  /* 复活币胶囊：有币才显示，跨过 2000 分时弹一下。
     注意 0 枚时也要把文字刷成 ×0 —— 否则下次显示出来的是上一次的旧数字。 */
  function paintRevives(pop) {
    if (!reviveBadge) return;
    if (reviveCountEl) reviveCountEl.textContent = '×' + state.revives;
    if (state.revives > 0) {
      reviveBadge.hidden = false;
      if (pop) {
        reviveBadge.classList.remove('pop');
        void reviveBadge.offsetWidth;
        reviveBadge.classList.add('pop');
      }
    } else {
      reviveBadge.hidden = true;
      reviveBadge.classList.remove('pop');
    }
  }

  /* 每累计 state.reviveStep 分，发一枚复活币（贪婪契约期间停发） */
  function grantRevives() {
    if (state.noReviveGrant) return;
    let got = 0;
    while (state.reviveGiven < Math.floor(state.score / state.reviveStep)) {
      state.reviveGiven++;
      state.revives++;
      got++;
    }
    if (!got) return;
    paintRevives(true);
    state.floats.push({ x: W / 2, y: 210, text: '+1 复活币', life: 1.4, big: true });
    Sound.merge(6);
  }

  /* 加分：默认吃「连锁计分 × 贪婪契约」倍率；flat=true 时原样加（跳过奖励）。
     返回实际加到的分数，方便飘字和结算显示。 */
  function addScore(n, x, y, text, flat) {
    const mult = flat ? 1 : state.comboMul * (state.greed ? 1.5 : 1);
    const gained = Math.round(n * mult);
    state.score += gained;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(BEST_KEY, String(state.best));
      bestEl.textContent = state.best;
    }
    scoreEl.textContent = state.score;
    bump(scoreEl);
    if (x !== undefined) {
      state.floats.push({ x, y, text: text || ('+' + gained), life: 1 });
    }
    grantRevives();
    queueCards();
    return gained;
  }

  /* 第 k 张卡的触发分数：30k(k+3) → 120, 300, 540, 840, 1200, 1620 ...
     （新卡让分数涨得更快，阈值同步 ×1.5，避免一局卡牌爆炸） */
  function cardThreshold(k) { return 30 * k * (k + 3); }

  function queueCards() {
    while (state.score >= cardThreshold(state.cardsGiven + 1)) {
      state.cardsGiven++;
      state.pendingCards++;
    }
  }

  function bump(el) {
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  /* ---------------------------------------------------------
   *  增强卡牌（肉鸽三选一）
   *  · 分数到 20k(k+3) 发一张卡：三选一，也可以「跳过 +80 分」
   *  · 每张卡效果都只改 state 里的 per-run 字段，reset 时全部恢复
   *  · 卡牌按钮静态写在 index.html 里，iOS 触觉覆盖层开屏时就能绑上
   * ------------------------------------------------------- */

  const RARITY_KEYS = ['c', 'r', 'e'];
  const RARITY_LABEL = { c: '普通', r: '稀有', e: '史诗' };

  /* ---------------------------------------------------------
   *  卡牌 = 立即效果（选中当场在棋盘上发生） + 持续效果
   * ------------------------------------------------------- */

  const CARDS = [
    /* —— 普通 —— */
    { id: 'heavy_drop', name: '重装空投', rarity: 'c', max: 2,
      desc: '落下一颗 奶蛙 v4', extra: '掉落池最低阶 +1',
      apply() {
        dropBonusBall(W / 2, 3);
        state.dropFloor = Math.min(2, state.dropFloor + 1);
      } },

    { id: 'combo_score', name: '连锁计分', rarity: 'c', max: 3,
      desc: '+30 分', extra: '合成分数 +20%（加算）',
      apply() {
        addScore(30, W / 2, 260, '+30', true);
        state.comboMul = Math.round((state.comboMul + 0.2) * 100) / 100;
      } },

    { id: 'calm', name: '冷静', rarity: 'c', max: 2,
      desc: '警戒线上移 16px', extra: '本局有效，可叠加',
      apply() {
        state.dangerY -= 16;             /* y 变小 = 线往顶部移，危险区变小 = 空间更多 */
        pulseDanger();
      } },

    { id: 'pressure', name: '耐压', rarity: 'c', max: 2,
      desc: '清掉警戒线以上的奶蛙', extra: '越线判负时长 +0.5 秒',
      apply() {
        clearAboveDanger();
        state.overLimit += 0.5;
      } },

    { id: 'swift', name: '疾风', rarity: 'c', max: 2,
      desc: '补落一颗当前「待投放」', extra: '投放冷却 −50ms',
      apply() {
        dropBonusBall(W / 2, state.pending);
        state.dropMs = Math.max(260, state.dropMs - 50);
      } },

    { id: 'tidy', name: '干净利落', rarity: 'c', max: 2,
      desc: '清掉场上最小的 3 颗', extra: '每次选卡再清掉最小的 2 颗',
      apply() {
        clearSmallest(3, 0);
        state.tidyCount += 2;
      } },

    { id: 'quake', name: '地震', rarity: 'c', max: 1,
      desc: '把所有奶蛙向上抛起并震屏',
      apply() {
        for (let i = 0; i < state.balls.length; i++) {
          const b = state.balls[i];
          if (b.dead) continue;
          b.vy -= 420;
          b.vx += (Math.random() - 0.5) * 80;
        }
        state.shake = Math.max(state.shake, 1.0);
        state.flash = Math.max(state.flash, 0.5);
        Sound.bonus();
      } },

    { id: 'lucky_coin', name: '幸运金币', rarity: 'c', max: 2,
      desc: '+50 分', extra: '每次合成额外 +2 分',
      apply() {
        addScore(50, W / 2, 260, '+50', true);
        state.mergeFlat += 2;
        state.flash = Math.max(state.flash, 0.4);
        Sound.bonus();
      } },

    { id: 'dividend', name: '分红', rarity: 'c', max: 2,
      desc: '+40 分', extra: '每次选卡额外 +15 分',
      apply() {
        addScore(40, W / 2, 260, '+40', true);
        state.pickBonus += 15;
        state.flash = Math.max(state.flash, 0.4);
        Sound.bonus();
      } },

    { id: 'magnet', name: '磁力聚拢', rarity: 'c', max: 2,
      desc: '把全场奶蛙向中间吸拢（可能连锁合成）', extra: '每次合成额外 +1 分',
      apply() {
        for (let i = 0; i < state.balls.length; i++) {
          const b = state.balls[i];
          if (b.dead) continue;
          b.vx += (W / 2 - b.x) * 2.0;
          b.vy -= 60;
        }
        state.shake = Math.max(state.shake, 0.55);
        state.flash = Math.max(state.flash, 0.45);
        state.mergeFlat += 1;
        Sound.bonus();
      } },

    { id: 'metronome', name: '节拍器', rarity: 'c', max: 2,
      desc: '连击 +2 并激活连击窗口', extra: '连击窗口 +0.25 秒',
      apply() {
        state.comboWindow += 0.25;
        addCombo(2);
        state.flash = Math.max(state.flash, 0.35);
      } },

    { id: 'time_merchant', name: '时间商人', rarity: 'c', max: 2,
      desc: '重抽次数 +1', extra: '本局有效',
      apply() {
        state.rerollsLeft += 1;
        state.flash = Math.max(state.flash, 0.3);
        Sound.card();
      } },

    { id: 'energy_core', name: '能量核心', rarity: 'c', max: 2,
      desc: '必杀能量 +30', extra: '合成获得的能量 +25%',
      apply() {
        state.energy = Math.min(ULT_MAX, state.energy + 30);
        state.energyMul = Math.round((state.energyMul + 0.25) * 100) / 100;
        paintUlt();
        state.flash = Math.max(state.flash, 0.35);
        Sound.card();
      } },

    /* —— 稀有 —— */
    { id: 'god_favor', name: '神之眷顾', rarity: 'r', max: 2,
      desc: '落下一颗 奶蛙 v6', extra: '双神奶蛙 +300 分，并额外 +1 枚复活币',
      apply() {
        dropBonusBall(W / 2, 5);
        state.godBonus += 300;
        state.godReviveBonus += 1;
      } },

    { id: 'skip_tier', name: '越级合成', rarity: 'r', max: 1,
      desc: '最小的 3 颗各升 1 级', extra: '12% 概率合成时连跳一级',
      apply() {
        upgradeBalls(3, false);
        state.skipChance = 0.12;
      } },

    { id: 'mirror', name: '镜像掉落', rarity: 'r', max: 1,
      desc: '空投两颗 奶蛙 v3', extra: '22% 概率「下一个」复制当前',
      apply() {
        dropBonusBall(W / 2 - 95, 2);
        dropBonusBall(W / 2 + 95, 2);
        state.mirrorChance = 0.22;
      } },

    { id: 'revive_deal', name: '复活折扣', rarity: 'r', max: 1,
      desc: '+1 枚复活币', extra: '复活币门槛 3000 → 2000 分',
      apply() {
        state.reviveStep = 2000;
        state.reviveGiven = Math.floor(state.score / state.reviveStep);
        state.revives += 1;
        paintRevives(true);
      } },

    { id: 'high_tier', name: '高阶溢价', rarity: 'r', max: 1,
      desc: '最大的一颗升 1 级（满级则 +100 分）', extra: '合成奶蛙 v6 及以上得分 +50%',
      apply() {
        if (!upgradeBalls(1, true)) addScore(100, W / 2, 260, '+100');
        state.highTierBonus = true;
      } },

    { id: 'crit', name: '暴击', rarity: 'r', max: 2,
      desc: '获得 1 次暴击（下次合并 ×4）', extra: '合成另有 10% 概率自发暴击',
      apply() {
        state.critCharges += 1;
        state.critChance = Math.min(1, Math.round((state.critChance + 0.1) * 100) / 100);
        paintCrit(true);
        state.flash = Math.max(state.flash, 0.4);
      } },

    { id: 'blackhole', name: '黑洞', rarity: 'r', max: 1,
      desc: '吸走最小的 8 颗，每颗 +15 分', extra: '每次选卡清理的 2 颗也各 +10 分',
      apply() {
        clearSmallest(8, 15);
        state.tidyCount += 2;
        state.tidyBonus = 10;
        state.shake = Math.max(state.shake, 0.6);
        state.flash = Math.max(state.flash, 0.6);
      } },

    { id: 'starfall', name: '天降大奶蛙', rarity: 'r', max: 1,
      desc: '落下一颗 奶蛙 v7（震屏）', extra: '合成奶蛙 v8 及以上额外 +25 分',
      apply() {
        dropBonusBall(W / 2, 6);
        state.v8Bonus = 25;
        state.shake = Math.max(state.shake, 0.7);
        state.flash = Math.max(state.flash, 0.6);
        Sound.bonus();
      } },

    { id: 'evolve', name: '大进化', rarity: 'r', max: 1,
      desc: '场上所有 奶蛙 v1/v2 各升 1 级', extra: '合成奶蛙 v6 及以上额外 +10 分',
      apply() {
        const picks = state.balls.filter((b) => !b.dead && b.tier <= 1);
        let count = 0;
        for (let k = 0; k < picks.length; k++) {
          const b = picks[k];
          const idx = state.balls.indexOf(b);
          if (idx < 0) continue;
          const nt = b.tier + 1;
          state.balls.splice(idx, 1);
          const nr = FRUITS[nt].r;
          const nb = makeBall(clamp(b.x, WALL + nr, W - WALL - nr), Math.min(b.y, H - WALL - nr), nt, b.vx * 0.5, b.vy * 0.5 - 120);
          nb.landed = true;
          nb.popAt = performance.now();
          state.balls.push(nb);
          burst(b.x, b.y, nt, 12, 220);
          count++;
        }
        if (count) {
          state.flash = Math.max(state.flash, 0.7);
          state.shake = Math.max(state.shake, 0.5);
          Sound.bonus();
        } else {
          dropBonusBall(W / 2, 2);       /* 场上没有 v1/v2 时改落一颗 奶蛙 v3 */
        }
        state.v6Bonus = 10;
      } },

    { id: 'clone', name: '克隆', rarity: 'r', max: 1,
      desc: '复制场上最大的一颗，再落下一颗同款', extra: '合成奶蛙 v10 及以上额外 +30 分',
      apply() {
        let top = null;
        for (let i = 0; i < state.balls.length; i++) {
          const b = state.balls[i];
          if (b.dead) continue;
          if (!top || b.r > top.r) top = b;
        }
        if (top) dropBonusBall(top.x, top.tier);
        else dropBonusBall(W / 2, 4);
        state.topBonus = 30;
        state.shake = Math.max(state.shake, 0.6);
        state.flash = Math.max(state.flash, 0.55);
        Sound.bonus();
      } },

    { id: 'dice', name: '命运骰子', rarity: 'r', max: 1,
      desc: '掷骰子：随机 +100 ~ 500 分', extra: '每次选卡再掷 1 次（+30 ~ 150 分）',
      apply() {
        state.dice = true;
        rollDice(false);
      } },

    { id: 'aftertaste', name: '余韵', rarity: 'r', max: 1,
      desc: '连击 +1', extra: '连击窗口 1.4→2.2 秒，每层加成 12%→18%',
      apply() {
        state.comboWindow += 0.8;
        state.comboStep = 0.18;
        addCombo(1);
        state.flash = Math.max(state.flash, 0.4);
      } },

    { id: 'cheat', name: '老千', rarity: 'r', max: 1,
      desc: '重抽次数 +2', extra: '之后每次重抽必出至少一张稀有及以上',
      apply() {
        state.rerollsLeft += 2;
        state.rareReroll = true;
        state.flash = Math.max(state.flash, 0.4);
        Sound.card();
      } },

    { id: 'bomb_drop', name: '炸弹空投', rarity: 'r', max: 1,
      desc: '中央落下一颗炸弹奶蛙（1.2 秒后爆炸）', extra: '之后每 5 次投放再落一颗炸弹',
      apply() {
        spawnBomb(W / 2);
        state.bombDrop = true;
        state.flash = Math.max(state.flash, 0.4);
      } },

    { id: 'chosen', name: '天选之人', rarity: 'r', max: 1,
      desc: '落下一颗 奶蛙 v5', extra: '掉落池里 v4 / v5 的权重翻倍',
      apply() {
        dropBonusBall(W / 2, 4);
        state.spawnHigh = true;
        state.flash = Math.max(state.flash, 0.4);
        Sound.bonus();
      } },

    { id: 'overload', name: '超载', rarity: 'r', max: 1,
      desc: '能量槽立刻充满', extra: '大招风暴倍率 1.25 → 1.5',
      apply() {
        state.ultTier = 1;
        state.energy = ULT_MAX;
        paintUlt();
        state.flash = Math.max(state.flash, 0.6);
        state.shake = Math.max(state.shake, 0.4);
        Sound.card();
      } },

    { id: 'echo', name: '回响', rarity: 'r', max: 1,
      desc: '再触发一次上一张卡（+1 层）', extra: '没有可复制的卡则 +60 分',
      apply() {
        const prev = state.lastCardId ? CARDS.filter((c) => c.id === state.lastCardId)[0] : null;
        if (prev && prev.id !== 'echo' && ownedStacks(prev.id) < prev.max) {
          state.buffs[prev.id] = ownedStacks(prev.id) + 1;
          prev.apply();
          state.floats.push({ x: W / 2, y: 300, text: '↩ ' + prev.name, life: 1.4, big: true });
        } else {
          addScore(60, W / 2, 260, '+60', true);
        }
      } },

    /* —— 史诗 —— */
    { id: 'undying', name: '不屈', rarity: 'e', max: 1,
      desc: '清掉警戒线以上的奶蛙，获得 🛡 护盾', extra: '越线时自动免费复活 1 次',
      apply() {
        clearAboveDanger();
        state.freeRevive += 1;
        paintShield(true);
      } },

    { id: 'twin', name: '双生掉落', rarity: 'e', max: 1,
      desc: '空投一对 奶蛙 v4', extra: '每 3 次投放，补落一颗同款',
      apply() {
        dropBonusBall(W / 2 - 95, 3);
        dropBonusBall(W / 2 + 95, 3);
        state.twinDrop = true;
      } },

    { id: 'greed', name: '贪婪契约', rarity: 'e', max: 1,
      desc: '+120 分，棋盘空间 −14px（警戒线下压）', extra: '所有得分 ×1.5',
      cost: '不再发放复活币',
      apply() {
        state.greed = true;
        state.noReviveGrant = true;      /* 先停发，避免这次 +120 又顺带发一枚复活币 */
        state.dangerY += 14;             /* y 变大 = 线往球堆压，空间变小 */
        pulseDanger();
        addScore(120, W / 2, 260, '+120', true);
      } },

    { id: 'mega_rain', name: '奶蛙雨', rarity: 'e', max: 1,
      desc: '空投三颗 奶蛙 v5', extra: '每次选卡再落一颗 奶蛙 v4',
      apply() {
        dropBonusBall(W / 2 - 110, 4);
        dropBonusBall(W / 2, 4);
        dropBonusBall(W / 2 + 110, 4);
        state.megaRain = true;
        state.shake = Math.max(state.shake, 0.55);
        state.flash = Math.max(state.flash, 0.55);
        Sound.bonus();
      } },

    { id: 'jackpot', name: '头奖', rarity: 'e', max: 1,
      desc: '立刻获得当前分数 25%（至少 +150）', extra: '所有得分 +10%',
      apply() {
        const bonus = Math.max(150, Math.round(state.score * 0.25));
        addScore(bonus, W / 2, 260, '+' + bonus, true);
        state.comboMul = Math.round((state.comboMul + 0.1) * 100) / 100;
        state.shake = Math.max(state.shake, 0.85);
        state.flash = Math.max(state.flash, 0.7);
        burst(W / 2, 260, 4, 26, 320);
        Sound.bonus();
      } },

    { id: 'nuke', name: '清场核爆', rarity: 'e', max: 1,
      desc: '清掉除最大 3 颗外的全部奶蛙，每颗 +8 分',
      apply() {
        const live = state.balls.filter((b) => !b.dead);
        live.sort((a, b) => b.r - a.r);
        const keep = live.slice(0, 3);
        let cleared = 0;
        for (let i = state.balls.length - 1; i >= 0; i--) {
          const b = state.balls[i];
          if (b.dead) continue;
          if (keep.indexOf(b) >= 0) continue;
          burst(b.x, b.y, b.tier, 12, 240);
          state.balls.splice(i, 1);
          cleared++;
        }
        const gain = cleared > 0 ? cleared * 8 : 50;
        addScore(gain, W / 2, 320, '+' + gain);
        state.shake = Math.max(state.shake, 1.0);
        state.flash = Math.max(state.flash, 1.0);
        state.freeze = Math.max(state.freeze, FREEZE_MS / 1000);
        Sound.bonus();
      } },

    { id: 'twin_god', name: '双子神降', rarity: 'e', max: 1,
      desc: '空投一对 奶蛙 v8（震屏）', extra: '双神奶蛙额外 +1 枚复活币',
      apply() {
        dropBonusBall(W / 2 - 95, 7);
        dropBonusBall(W / 2 + 95, 7);
        state.godReviveBonus += 1;
        state.shake = Math.max(state.shake, 0.85);
        state.flash = Math.max(state.flash, 0.7);
        Sound.bonus();
      } },

    { id: 'chain_blast', name: '连锁反应', rarity: 'e', max: 1,
      desc: '连击 +3 并震屏', extra: '连击 ≥4 时，每次合成额外清掉最小 1 颗并 +12 分',
      apply() {
        state.chainBlast = true;
        addCombo(3);
        state.shake = Math.max(state.shake, 0.6);
        state.flash = Math.max(state.flash, 0.55);
        Sound.bonus();
      } },

    { id: 'aftershock', name: '余震', rarity: 'e', max: 1,
      desc: '立刻释放一次免费大招', extra: '大招结束后 5 秒内合成分数再 ×1.5',
      apply() {
        state.ultEcho = true;
        activateUlt(true);
      } },

    { id: 'midas', name: '点石成金', rarity: 'e', max: 1,
      desc: '把场上最大的一颗变成金奶蛙，并 +200 分', extra: '金奶蛙参与合成时额外 +150 分',
      apply() {
        makeGoldenLargest();
        state.goldBonus = 150;
        addScore(200, W / 2, 260, '+200', true);
        state.shake = Math.max(state.shake, 0.7);
        state.flash = Math.max(state.flash, 0.7);
        Sound.bonus();
      } },

    { id: 'execute', name: '处刑时刻', rarity: 'e', max: 1,
      desc: '获得 1 次暴击，暴击倍率 ×4 → ×7', extra: '之后所有暴击永久变为 ×7',
      apply() {
        state.critMult = 7;
        state.critCharges += 1;
        paintCrit(true);
        state.flash = Math.max(state.flash, 0.55);
        state.shake = Math.max(state.shake, 0.45);
        Sound.bonus();
      } },

    { id: 'allin', name: '梭哈', rarity: 'e', max: 1,
      desc: '50% 当前分数翻倍，50% 当前分数 −30%', extra: '所有得分 +10%',
      apply() {
        state.comboMul = Math.round((state.comboMul + 0.1) * 100) / 100;
        const before = state.score;
        if (Math.random() < 0.5) {
          const gain = Math.max(30, before);
          addScore(gain, W / 2, 260, '🎉 梭哈成功 +' + gain, true);
          state.flash = Math.max(state.flash, 1.0);
          state.shake = Math.max(state.shake, 0.85);
          burst(W / 2, 260, 4, 30, 340);
          Sound.bonus();
        } else {
          const loss = Math.round(before * 0.3);
          state.score = before - loss;
          if (scoreEl) { scoreEl.textContent = state.score; bump(scoreEl); }
          state.flash = Math.max(state.flash, 0.5);
          state.shake = Math.max(state.shake, 0.5);
          state.floats.push({ x: W / 2, y: 260, text: '💸 梭哈失败 −' + loss, life: 1.7, big: true });
          Sound.over();
        }
      } }
  ];

  let cardOptions = [];
  let banMode = false;
  let pickingCard = false;
  let pickedCard = null;
  let toastTimer = 0;

  function ownedStacks(id) { return state.buffs[id] || 0; }

  /* —— 即时效果用到的棋盘操作 —— */

  /* 立刻在棋盘顶部放下一颗（选卡瞬间就能看见，恢复后自然落下） */
  function dropBonusBall(x, tier) {
    const [lo, hi] = aimLimit(tier);
    const y = Math.max(DROP_Y, FRUITS[tier].r + 6);   /* 大球贴顶放，避免上半截被裁掉 */
    state.balls.push(makeBall(clamp(x, lo, hi), y, tier, 0, 130));
    Sound.drop();
  }

  /* 命运骰子：1–6 点对应不同分数（small=true 为选卡附带的小骰） */
  function rollDice(small) {
    const pips = 1 + Math.floor(Math.random() * 6);
    const table = small ? [30, 50, 70, 90, 110, 150] : [100, 150, 200, 250, 300, 500];
    const gain = table[pips - 1];
    addScore(gain, W / 2, 300, '🎲 ' + pips + ' 点 +' + gain, true);
    state.flash = Math.max(state.flash, small ? 0.35 : 0.6);
    state.shake = Math.max(state.shake, small ? 0.3 : 0.7);
    Sound.bonus();
    return gain;
  }

  /* 清掉警戒线以上的奶蛙，并把越线计时清零 */
  function clearAboveDanger() {
    let n = 0;
    for (let i = state.balls.length - 1; i >= 0; i--) {
      const b = state.balls[i];
      if (b.dead) continue;
      if (b.y - b.r < state.dangerY + 6) {
        burst(b.x, b.y, b.tier, 12, 210);
        state.balls.splice(i, 1);
        n++;
      }
    }
    for (let i = 0; i < state.balls.length; i++) state.balls[i].overTime = 0;
    if (n) {
      state.flash = Math.max(state.flash, 0.6);
      state.shake = Math.max(state.shake, 0.5);
      Sound.bonus();
    }
    return n;
  }

  /* 清掉最小的 n 颗（按半径）；bonusEach > 0 时每颗额外加这么多分 */
  function clearSmallest(n, bonusEach) {
    let count = 0;
    while (count < n) {
      let idx = -1;
      let minR = Infinity;
      for (let i = 0; i < state.balls.length; i++) {
        const b = state.balls[i];
        if (b.dead) continue;
        if (b.r < minR) { minR = b.r; idx = i; }
      }
      if (idx < 0) break;
      const b = state.balls[idx];
      burst(b.x, b.y, b.tier, 14, 240);
      state.balls.splice(idx, 1);
      count++;
    }
    if (count) {
      Sound.drop();
      if (bonusEach > 0) addScore(count * bonusEach, W / 2, 300, '+' + (count * bonusEach));
    }
    return count;
  }

  function tidyBoard() {
    if (state.tidyCount > 0) clearSmallest(state.tidyCount, state.tidyBonus);
  }

  /* 把 n 颗奶蛙各升 1 级：largest=false 取最小的一批，true 取最大的一颗。
     不会在同一次里重复选中升过级的那颗；返回实际升级数量（满级跳过）。 */
  function upgradeBalls(n, largest) {
    const cand = state.balls.filter((b) => !b.dead && b.tier < MAX_TIER);
    cand.sort((a, b) => largest ? (b.r - a.r) : (a.r - b.r));
    const picks = cand.slice(0, n);
    let count = 0;
    for (let k = 0; k < picks.length; k++) {
      const b = picks[k];
      const idx = state.balls.indexOf(b);
      if (idx < 0) continue;
      const nt = b.tier + 1;
      state.balls.splice(idx, 1);
      const nr = FRUITS[nt].r;
      const nx = clamp(b.x, WALL + nr, W - WALL - nr);
      const ny = Math.min(b.y, H - WALL - nr);
      const nb = makeBall(nx, ny, nt, b.vx * 0.5, b.vy * 0.5 - 140);
      nb.landed = true;
      nb.popAt = performance.now();
      state.balls.push(nb);
      burst(b.x, b.y, nt, 14, 230);
      Sound.merge(nt);
      if (nt === LAUGH_TIER) Sound.v10();   /* 卡牌把奶蛙升到 v10 也算「出 v10」 */
      else if (nt >= 7) scheduleV10Load();
      count++;
    }
    if (count) state.flash = Math.max(state.flash, 0.7);
    return count;
  }

  /* 警戒线变动的脉冲高亮（冷静 / 贪婪） */
  function pulseDanger() {
    state.dangerPulseUntil = performance.now() + 1300;
  }

  /* 不屈护盾徽章 */
  function paintShield(pop) {
    if (!shieldBadge) return;
    if (shieldCountEl) shieldCountEl.textContent = '×' + state.freeRevive;
    if (state.freeRevive > 0) {
      shieldBadge.hidden = false;
      if (pop) {
        shieldBadge.classList.remove('pop');
        void shieldBadge.offsetWidth;
        shieldBadge.classList.add('pop');
      }
    } else {
      shieldBadge.hidden = true;
      shieldBadge.classList.remove('pop');
    }
  }

  /* 暴击徽章 */
  function paintCrit(pop) {
    if (!critBadge) return;
    if (critCountEl) critCountEl.textContent = '×' + state.critCharges;
    if (state.critCharges > 0) {
      critBadge.hidden = false;
      if (pop) {
        critBadge.classList.remove('pop');
        void critBadge.offsetWidth;
        critBadge.classList.add('pop');
      }
    } else {
      critBadge.hidden = true;
      critBadge.classList.remove('pop');
    }
  }

  /* —— 连击 —— */

  function bumpCombo() {
    state.combo += 1;
    state.comboTimer = state.comboWindow;
    paintCombo(true);
    if (state.combo >= 5) {
      state.shake = Math.max(state.shake, Math.min(0.42, 0.08 + state.combo * 0.03));
    }
  }

  function addCombo(n) {
    state.combo += n;
    state.comboTimer = state.comboWindow;
    paintCombo(true);
  }

  function comboMult() {
    return 1 + state.comboStep * Math.min(Math.max(state.combo - 1, 0), COMBO_CAP);
  }

  function paintCombo(pop) {
    if (!comboBadge) return;
    if (comboCountEl) comboCountEl.textContent = '×' + state.combo;
    if (state.combo >= 2 && !state.over) {
      comboBadge.hidden = false;
      if (pop) {
        comboBadge.classList.remove('pop');
        void comboBadge.offsetWidth;
        comboBadge.classList.add('pop');
      }
    } else {
      comboBadge.hidden = true;
      comboBadge.classList.remove('pop');
    }
  }

  /* —— 必杀能量 —— */

  function addEnergy(v) {
    if (state.over) return;
    state.energy = Math.min(ULT_MAX, state.energy + v * state.energyMul);
    paintUlt(false);
  }

  function paintUlt() {
    if (!ultBtn) return;
    const pct = Math.min(100, Math.round(state.energy));
    const ready = state.energy >= ULT_MAX && !state.over;
    ultBtn.hidden = state.over || (!ready && state.energy <= 0);
    ultBtn.classList.toggle('ready', ready);
    ultBtn.style.setProperty('--pct', pct + '%');
    if (ultLabel) ultLabel.textContent = ready ? '释放风暴' : pct + '%';
  }

  function activateUlt(free) {
    if (state.over) return false;
    if (!free) {
      if (state.paused || state.energy < ULT_MAX) return false;
      state.energy = 0;
    }
    clearAboveDanger();
    dropBonusBall(W / 2, 5);            /* 落下一颗 奶蛙 v6 */
    state.ultTimer = ULT_TIME;
    if (state.ultEcho) state.echoPending = true;
    state.shake = Math.max(state.shake, 1.0);
    state.flash = Math.max(state.flash, 1.1);
    state.freeze = Math.max(state.freeze, FREEZE_MS / 1000);
    showToast('⚡ 奶蛙风暴', '清掉线上奶蛙 · ' + ULT_TIME + ' 秒内合成分数 ×' + (state.ultTier ? '1.5' : '1.25'), 'e');
    Sound.bonus();
    paintUlt();
    return true;
  }

  /* —— 炸弹奶蛙 / 金奶蛙 —— */

  function spawnBomb(x) {
    const tier = 2;
    const r = FRUITS[tier].r;
    const b = makeBall(clamp(x, WALL + r + 1, W - WALL - r - 1), Math.max(DROP_Y, r + 6), tier, 0, 120);
    b.kind = 'bomb';
    b.fuse = 1.2;
    state.balls.push(b);
    Sound.drop();
    return b;
  }

  function explodeBomb(b) {
    const R = 132;
    let cleared = 0;
    for (let i = state.balls.length - 1; i >= 0; i--) {
      const o = state.balls[i];
      if (o === b || o.dead) continue;
      const dx = o.x - b.x;
      const dy = o.y - b.y;
      const rr = R + o.r * 0.5;
      if (dx * dx + dy * dy > rr * rr) continue;
      if (o.kind === 'bomb') { o.fuse = Math.min(o.fuse || 0.15, 0.15); continue; }   /* 连锁引爆 */
      burst(o.x, o.y, o.tier, 10, 250);
      state.balls.splice(i, 1);
      cleared++;
    }
    const self = state.balls.indexOf(b);
    if (self >= 0) state.balls.splice(self, 1);
    burst(b.x, b.y, 4, 44, 480);
    state.particles.push({ x: b.x, y: b.y, vx: 0, vy: 0, r: 26, life: 1, decay: 2.6, color: '#ffb347' });
    state.shake = Math.max(state.shake, 0.95);
    state.flash = Math.max(state.flash, 0.8);
    state.freeze = Math.max(state.freeze, FREEZE_MS / 1000);
    if (cleared > 0) addScore(cleared * 8, b.x, b.y - 40, '+' + (cleared * 8));
    Sound.bonus();
  }

  function makeGoldenLargest() {
    let top = null;
    for (let i = 0; i < state.balls.length; i++) {
      const b = state.balls[i];
      if (b.dead || b.kind === 'bomb' || b.kind === 'golden') continue;
      if (!top || b.r > top.r) top = b;
    }
    if (top) {
      top.kind = 'golden';
      top.popAt = performance.now();
      return top;
    }
    dropBonusBall(W / 2, 3);
    const nb = state.balls[state.balls.length - 1];
    if (nb) { nb.kind = 'golden'; nb.popAt = performance.now(); }
    return nb;
  }

  /* 棋盘顶部横幅：选卡 / 触发时的即时文字反馈 */
  function showToast(title, desc, rarity) {
    if (!buffToast) return;
    if (buffToastName) buffToastName.textContent = title || '';
    if (buffToastDesc) buffToastDesc.textContent = desc || '';
    buffToast.classList.remove('rar-c', 'rar-r', 'rar-e');
    if (rarity) buffToast.classList.add('rar-' + rarity);
    buffToast.hidden = false;
    void buffToast.offsetWidth;
    buffToast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      buffToast.classList.remove('show');
      toastTimer = setTimeout(() => { buffToast.hidden = true; toastTimer = 0; }, 220);
    }, 1900);
  }

  function hideToast() {
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = 0; }
    if (buffToast) {
      buffToast.classList.remove('show');
      buffToast.hidden = true;
    }
  }

  /* 延迟空投（双生掉落的补落） */
  function queueAirdrop(x, tier, delay) {
    state.airdropQueue.push({ x: x, tier: tier, t: delay || 0 });
    state.airdropQueue.sort((a, b) => a.t - b.t);
  }

  /* —— 抽卡 —— */

  function cardAvailable(card, used) {
    if (state.banned && state.banned[card.id]) return false;
    return ownedStacks(card.id) < card.max && !(used && used[card.id]);
  }

  /* 抽 n 张不重复的卡：先按序号掷稀有度（1–2 张不出史诗），再在对应池里随机。
     excludeIds：重抽/封禁时把旧三张先排除，尽量不出现重复
     forceRare：老千的效果，保证至少一张稀有及以上 */
  function drawCards(n, ordinal, excludeIds, forceRare) {
    const weights = ordinal <= 2 ? [0.75, 0.25, 0]
                  : ordinal <= 5 ? [0.55, 0.35, 0.10]
                  : [0.40, 0.40, 0.20];
    const used = {};
    if (excludeIds) {
      for (let i = 0; i < excludeIds.length; i++) used[excludeIds[i]] = true;
    }
    const out = [];
    const poolOf = (rar) => CARDS.filter((c) => c.rarity === rar && cardAvailable(c, used));

    for (let i = 0; i < n; i++) {
      let r = Math.random(), acc = 0, want = 0;
      for (let k = 0; k < 3; k++) { acc += weights[k]; if (r < acc) { want = k; break; } }
      let pool = [];
      for (let k = want; k >= 0; k--) { pool = poolOf(RARITY_KEYS[k]); if (pool.length) break; }
      if (!pool.length) {
        for (let k = want + 1; k < 3; k++) { pool = poolOf(RARITY_KEYS[k]); if (pool.length) break; }
      }
      if (!pool.length) break;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      used[pick.id] = true;
      out.push(pick);
    }

    /* 至少给一张普通，免得三张全是高阶卡没得选（老千的保底稀有重抽不适用） */
    if (!forceRare && out.length && !out.some((c) => c.rarity === 'c')) {
      const commons = poolOf('c');
      if (commons.length) {
        out[out.length - 1] = commons[Math.floor(Math.random() * commons.length)];
      }
    }
    /* 老千：重抽必出至少一张稀有及以上 */
    if (forceRare && out.length && !out.some((c) => c.rarity !== 'c')) {
      const highs = CARDS.filter((c) => c.rarity !== 'c' && cardAvailable(c, null) && !out.some((o) => o.id === c.id));
      if (highs.length) out[out.length - 1] = highs[Math.floor(Math.random() * highs.length)];
    }
    return out;
  }

  function describeFoot(card) {
    const owned = ownedStacks(card.id);
    let t = card.max > 1 ? ('最多叠 ' + card.max + ' 层') : '不可叠加';
    if (owned > 0) t += ' · 已有 ' + owned + ' 层';
    return t;
  }

  /* 只改内部 span，不动按钮本身（不能清掉 iOS 触觉覆盖层和 ios-haptic-host） */
  function fillCardButton(btn, card) {
    btn.hidden = false;
    btn.classList.remove('rar-c', 'rar-r', 'rar-e', 'is-picked', 'is-dim');
    btn.classList.add('rar-' + card.rarity);
    btn.dataset.cardId = card.id;
    const set = (sel, text) => {
      const el = btn.querySelector(sel);
      if (!el) return;
      el.textContent = text || '';
      el.hidden = !text;
    };
    const rarityEl = btn.querySelector('.buff-rarity');
    if (rarityEl) rarityEl.textContent = RARITY_LABEL[card.rarity] + (card.cost ? ' · 有代价' : '');
    set('.buff-name', card.name);
    set('.buff-desc', card.desc ? ('立即：' + card.desc) : '');
    set('.buff-extra', card.extra ? ('持续：' + card.extra) : '');
    set('.buff-cost', card.cost ? ('代价：' + card.cost) : '');
    set('.buff-foot', describeFoot(card));
  }

  /* —— 侧栏 / 结算的增强标签 —— */

  function ownedChipsInto(box) {
    box.textContent = '';
    const owned = CARDS.filter((c) => ownedStacks(c.id) > 0);
    for (let i = 0; i < owned.length; i++) {
      const c = owned[i];
      const chip = document.createElement('span');
      chip.className = 'buff-chip rar-' + c.rarity;
      chip.textContent = c.name + (ownedStacks(c.id) > 1 ? ' ×' + ownedStacks(c.id) : '');
      box.appendChild(chip);
    }
    return owned.length;
  }

  function paintBuffs() {
    if (!buffBox || !buffChips) return;
    buffBox.hidden = ownedChipsInto(buffChips) === 0;
  }

  function paintOverBuffs() {
    if (!overBuffs || !overBuffChips) return;
    overBuffs.hidden = ownedChipsInto(overBuffChips) === 0;
  }

  /* 把一组选项填到三个槽位里 */
  function showCardOptions(options) {
    cardOptions = options;
    cardBtns.forEach((btn, i) => {
      const card = options[i];
      if (!card) {
        btn.hidden = true;
        btn.classList.remove('rar-c', 'rar-r', 'rar-e', 'is-picked', 'is-dim');
        btn.dataset.cardId = '';
        return;
      }
      fillCardButton(btn, card);
    });
  }

  function paintCardFoot() {
    if (cardRerollBtn) {
      cardRerollBtn.textContent = '重抽 · 剩 ' + state.rerollsLeft;
      cardRerollBtn.disabled = state.rerollsLeft <= 0;
    }
    if (cardBanBtn) {
      cardBanBtn.textContent = banMode ? '取消封禁' : ('封禁 · 剩 ' + state.bansLeft);
      cardBanBtn.disabled = !banMode && state.bansLeft <= 0;
    }
    if (cardNote) {
      cardNote.textContent = banMode
        ? '🚫 点一张卡牌封禁：本局不再出现'
        : '游戏已暂停 · 选完立即生效并继续';
    }
  }

  function setBanMode(on) {
    banMode = !!on;
    if (cardModal) cardModal.classList.toggle('ban-mode', banMode);
    paintCardFoot();
  }

  function onBanCard(index) {
    if (!state.paused || pickingCard) return;
    const card = cardOptions[index];
    if (!card) return;
    state.banned[card.id] = true;
    state.bansLeft = Math.max(0, state.bansLeft - 1);
    setBanMode(false);
    const exclude = cardOptions.map((c) => c.id);
    const options = drawCards(3, state.cardsOffered, exclude);
    if (options.length) {
      showCardOptions(options);
      Sound.drop();
    } else {
      closeCardPick();
    }
  }

  function onBanToggle() {
    if (!state.paused || pickingCard) return;
    if (!banMode && state.bansLeft <= 0) return;
    setBanMode(!banMode);
  }

  function onRerollCard() {
    if (!state.paused || pickingCard || state.rerollsLeft <= 0) return;
    setBanMode(false);
    const exclude = cardOptions.map((c) => c.id);
    const options = drawCards(3, state.cardsOffered, exclude, state.rareReroll);
    if (!options.length) return;            /* 卡池见底：不扣次数 */
    state.rerollsLeft--;
    showCardOptions(options);
    paintCardFoot();
    Sound.card();
  }

  /* —— 弹窗流程 —— */

  function openCardPick() {
    if (state.paused || state.pendingCards <= 0) return;
    if (!cardModal) { state.pendingCards = 0; return; }
    /* 作者 / 设置弹窗还开着时不抢焦点，等它关掉 */
    if (document.querySelector('.modal.show')) return;

    state.pendingCards--;
    state.cardsOffered++;
    const options = drawCards(3, state.cardsOffered);

    /* 卡池全叠满了：直接折算成跳过奖励，不再弹窗 */
    if (!options.length) {
      addScore(SKIP_BONUS, W / 2, 210, '+' + SKIP_BONUS + ' 跳过', true);
      return;
    }

    hideToast();
    pickingCard = false;
    pickedCard = null;
    banMode = false;
    if (cardModal) cardModal.classList.remove('ban-mode');
    showCardOptions(options);
    if (cardSub) cardSub.textContent = '第 ' + state.cardsOffered + ' 张 · 当前 ' + state.score + ' 分 · 选一张当场生效';
    paintCardFoot();

    state.paused = true;
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { /* 忽略 */ }
    cardModal.classList.add('show');
    cardModal.setAttribute('aria-hidden', 'false');
    Sound.card();
  }

  function closeCardPick() {
    state.paused = false;
    cardOptions = [];
    pickingCard = false;
    pickedCard = null;
    banMode = false;
    if (cardModal) cardModal.classList.remove('ban-mode');
    if (cardGrid) cardGrid.classList.remove('picking');
    cardBtns.forEach((btn) => btn.classList.remove('is-picked', 'is-dim'));
    if (cardModal) {
      cardModal.classList.remove('show');
      cardModal.setAttribute('aria-hidden', 'true');
    }
  }

  /* 真正落账：先结算此前拿到的「干净利落」清场，再叠加新卡（立即 + 持续） */
  function applyCard(card) {
    tidyBoard();
    /* 奶蛙雨：之后每次选卡额外落一颗 v4（本次选的就是它时不算） */
    if (state.megaRain && card.id !== 'mega_rain') {
      dropBonusBall(80 + Math.random() * 260, 3);
    }
    /* 分红：之后每次选卡固定加分 */
    if (state.pickBonus > 0) {
      addScore(state.pickBonus, W / 2, 330, '+' + state.pickBonus, true);
    }
    /* 命运骰子：之后每次选卡再掷一次小骰 */
    if (state.dice && card.id !== 'dice') rollDice(true);
    state.buffs[card.id] = ownedStacks(card.id) + 1;
    card.apply();
    state.lastCardId = card.id;      /* 「回响」在 apply 里读的是上一张，所以写在后面 */
    paintBuffs();
  }

  function finishCardPick() {
    if (!pickingCard) return;
    const card = pickedCard;
    closeCardPick();
    if (card) {
      showToast('「' + card.name + '」', card.desc + (card.cost ? ' · 代价：' + card.cost : ''), card.rarity);
    }
  }

  function onPickCard(index) {
    if (!state.paused || pickingCard) return;
    if (banMode) { onBanCard(index); return; }
    const card = cardOptions[index];
    if (!card) return;
    pickingCard = true;
    pickedCard = card;

    /* 点中的卡亮起、其余变暗，稍等 160ms 再收起，让点击有落点 */
    cardBtns.forEach((btn, i) => {
      btn.classList.toggle('is-picked', i === index);
      btn.classList.toggle('is-dim', i !== index && !btn.hidden);
    });
    if (cardGrid) cardGrid.classList.add('picking');

    applyCard(card);
    state.floats.push({ x: W / 2, y: 250, text: '✨ ' + card.name, life: 1.6, big: true });
    Sound.bonus();

    setTimeout(finishCardPick, 160);
  }

  function onSkipCard() {
    if (!state.paused || pickingCard) return;
    setBanMode(false);
    closeCardPick();
    addScore(SKIP_BONUS, W / 2, 210, '+' + SKIP_BONUS + ' 跳过', true);
    Sound.drop();
  }

  if (cardModal) {
    cardBtns.forEach((btn, i) => btn.addEventListener('click', () => onPickCard(i)));
    if (cardSkipBtn) cardSkipBtn.addEventListener('click', onSkipCard);
    if (cardRerollBtn) cardRerollBtn.addEventListener('click', onRerollCard);
    if (cardBanBtn) cardBanBtn.addEventListener('click', onBanToggle);
  }
  if (ultBtn) ultBtn.addEventListener('click', () => activateUlt(false));

  /* ---------------------------------------------------------
   *  投放 & 控制
   * ------------------------------------------------------- */

  function aimLimit(tier) {
    const r = FRUITS[tier].r * shapeOf(tier).rb;   // 用碰撞外形而不是圆形
    return [WALL + r + 0.5, W - WALL - r - 0.5];
  }

  function moveAim(x) {
    const [lo, hi] = aimLimit(state.pending);
    state.aimX = clamp(x, lo, hi);
  }

  function tryDrop() {
    if (state.over || !state.ready || state.paused) return;
    const tier = state.pending;
    const [lo, hi] = aimLimit(tier);
    const x = clamp(state.aimX, lo, hi);

    const ball = makeBall(x, DROP_Y, tier, 0, 130);
    state.balls.push(ball);

    state.ready = false;
    state.cooldown = state.dropMs / 1000;
    state.pending = state.next;
    state.next = pickSpawnTier(state.pending);   // 和当前这颗不一样（镜像掉落可覆盖）
    Sound.drop();
    drawNext();
    if (state.balls.length > 90) state.balls = state.balls.filter(b => !b.dead);

    /* 双生掉落：每 3 次投放，0.45 秒后在旁边补落一颗同款 */
    if (state.twinDrop) {
      state.dropCount++;
      if (state.dropCount % 3 === 0) {
        const [tlo, thi] = aimLimit(tier);
        const tx = clamp(x < W / 2 ? x + 78 : x - 78, tlo, thi);
        queueAirdrop(tx, tier, 0.45);
      }
    }

    /* 炸弹空投：之后每 5 次投放再落一颗炸弹 */
    if (state.bombDrop) {
      state.bombCount++;
      if (state.bombCount % 5 === 0) spawnBomb(clamp(state.aimX, 40, W - 40));
    }
  }

  /* ---------------------------------------------------------
   *  判负
   * ------------------------------------------------------- */

  function checkGameOver(dt) {
    let danger = false;
    for (let i = 0; i < state.balls.length; i++) {
      const b = state.balls[i];
      if (b.dead || !b.landed || b.kind === 'bomb') continue;
      const top = b.y - b.r;

      if (top < state.dangerY) {
        danger = true;                     // 只要线上方有东西，虚线就闪红
        /* 只有「卡在线上方且基本停住」才计时：
           被弹起来、正在飞过线的不算，免得误判 */
        if (b.vx * b.vx + b.vy * b.vy < REST_SPEED2) {
          b.overTime += dt;
          if (b.overTime > state.overLimit) { gameOver(); return; }
        } else {
          b.overTime = Math.max(0, b.overTime - dt * 2);
        }
      } else {
        /* 回到线下方 → 按 2 倍速倒扣，所以长时间待在线上方才会攒起来 */
        b.overTime = Math.max(0, b.overTime - dt * 2);
        if (b.overTime > 0) danger = true;
      }
    }
    state.danger = danger;
  }

  /* 正式结算：弹结算窗 */
  function settle() {
    if (revivePromptEl) revivePromptEl.hidden = true;
    if (overPanelEl) overPanelEl.hidden = false;
    paintOverBuffs();
    if (overlayEl) overlayEl.classList.add('show');
  }

  /* 越线那一屏：有复活币就先问一句 */
  function askRevive() {
    if (reviveScoreEl) reviveScoreEl.textContent = state.score;
    if (reviveLeftEl) reviveLeftEl.textContent = '还剩 ' + state.revives + ' 枚';
    if (revivePromptEl) revivePromptEl.hidden = false;
    if (overPanelEl) overPanelEl.hidden = true;
    if (overlayEl) overlayEl.classList.add('show');
  }

  /* 复活 / 不屈共用的清场：清掉最顶上那颗，再把仍压在警戒线以上的清掉
     （只清一颗的话会立刻再输），越线计时清零，给玩家一个反应窗口。 */
  function reviveClear() {
    let top = -1;
    let topEdge = Infinity;
    for (let i = 0; i < state.balls.length; i++) {
      const b = state.balls[i];
      if (b.dead) continue;
      const edge = b.y - b.r;
      if (edge < topEdge) { topEdge = edge; top = i; }
    }
    if (top >= 0) state.balls.splice(top, 1);

    state.balls = state.balls.filter((b) => !b.dead && (b.y - b.r) >= state.dangerY + 6);

    for (let i = 0; i < state.balls.length; i++) state.balls[i].overTime = 0;
  }

  function gameOver() {
    if (state.over) return;

    /* 不屈：本局第一次越线时自动免费复活（不消耗复活币） */
    if (state.freeRevive > 0) {
      state.freeRevive--;
      paintShield(false);
      showToast('🛡 不屈', '越线自动复活，不耗复活币', 'e');
      reviveClear();
      state.over = false;
      state.danger = false;
      state.ready = true;
      state.cooldown = 0;
      state.flash = 1.0;
      state.freeze = FREEZE_MS / 1000;
      state.floats.push({ x: W / 2, y: 210, text: '💪 不屈：自动复活', life: 1.6, big: true });
      Sound.bonus();
      return;
    }

    state.over = true;
    paintUlt();
    paintCombo(false);
    finalScoreEl.textContent = state.score;
    finalBestEl.textContent = state.best;
    Sound.over();
    if (state.revives > 0) { askRevive(); return; }
    settle();
  }

  /* 复活：用一枚复活币清场接着玩。返回 false 表示当前不能复活。 */
  function revive() {
    if (!state.over || state.revives <= 0) return false;

    reviveClear();

    state.revives--;
    state.over = false;
    state.danger = false;
    state.ready = true;
    state.cooldown = 0;
    state.flash = 0.6;               // 闪一下，让玩家知道救回来了
    paintUlt();
    if (revivePromptEl) revivePromptEl.hidden = true;
    if (overlayEl) overlayEl.classList.remove('show');
    paintRevives(false);
    return true;
  }

  function reset() {
    Sound.stopV10();          /* 重开时掐掉还没笑完的 v10 音效 */
    state.balls.length = 0;
    state.particles.length = 0;
    state.floats.length = 0;
    state.score = 0;
    state.over = false;
    state.ready = true;
    state.cooldown = 0;
    state.flash = 0;
    state.danger = false;
    state.aimX = W / 2;
    state.revives = 0;        // 复活币只在本局有效，重开清零
    state.reviveGiven = 0;
    state.freeze = 0;

    /* 增强卡牌：整局构筑清空，所有数值回到默认 */
    closeCardPick();
    state.buffs = {};
    state.cardsGiven = 0;
    state.cardsOffered = 0;
    state.pendingCards = 0;
    state.dropFloor = 0;
    state.comboMul = 1;
    state.greed = false;
    state.highTierBonus = false;
    state.godBonus = MAX_BONUS;
    state.godReviveBonus = 0;
    state.skipChance = 0;
    state.mirrorChance = 0;
    state.dangerY = DANGER_Y;
    state.overLimit = OVER_LIMIT;
    state.dropMs = DROP_MS;
    state.reviveStep = REVIVE_STEP;
    state.noReviveGrant = false;
    state.freeRevive = 0;
    state.tidyCount = 0;
    state.twinDrop = false;
    state.dropCount = 0;
    state.airdropQueue = [];
    state.dangerPulseUntil = 0;
    state.shake = 0;
    state.critCharges = 0;
    state.critChance = 0;
    state.mergeFlat = 0;
    state.v8Bonus = 0;
    state.tidyBonus = 0;
    state.megaRain = false;
    state.pickBonus = 0;
    state.v6Bonus = 0;
    state.topBonus = 0;
    state.dice = false;
    state.combo = 0;
    state.comboTimer = 0;
    state.comboWindow = COMBO_WINDOW;
    state.comboStep = COMBO_STEP;
    state.chainBlast = false;
    state.lastCardId = null;
    state.rerollsLeft = 2;
    state.bansLeft = 1;
    state.banned = {};
    state.spawnHigh = false;
    state.rareReroll = false;
    state.energy = 0;
    state.energyMul = 1;
    state.ultTier = 0;
    state.ultEcho = false;
    state.ultTimer = 0;
    state.echoTimer = 0;
    state.echoPending = false;
    state.critMult = 4;
    state.bombDrop = false;
    state.bombCount = 0;
    state.goldBonus = 0;
    hideToast();
    paintShield(false);
    paintCrit(false);
    paintCombo(false);
    paintUlt();
    paintBuffs();

    state.pending = pickSpawnTier();
    state.next = pickSpawnTier(state.pending);
    if (overlayEl) overlayEl.classList.remove('show');
    if (revivePromptEl) revivePromptEl.hidden = true;
    if (overPanelEl) overPanelEl.hidden = false;
    paintRevives(false);
    scoreEl.textContent = '0';
    bestEl.textContent = state.best;
    drawNext();
  }

  /* ---------------------------------------------------------
   *  绘制
   * ------------------------------------------------------- */

  function drawFruit(c, x, y, r, tier, angle, scale, squashShape) {
    const f = FRUITS[tier];
    const s = scale === undefined ? 1 : scale;

    c.save();
    c.translate(x, y);
    /* 撞击挤压：沿法线压扁、垂直拉伸（世界坐标，先于水果自身旋转） */
    if (squashShape && squashShape.k > 0.004) {
      c.rotate(squashShape.a);
      c.scale(1 - squashShape.k, 1 + squashShape.k * 0.85);
      c.rotate(-squashShape.a);
    }
    if (s !== 1) c.scale(s, s);
    c.rotate(angle || 0);

    /* —— 贴图模式：主体直接画 PNG，画布边长按 ASSET_FILL 换算，保证视觉大小 = 物理直径 —— */
    if (f.img) {
      const box = (r * 2) / ASSET_FILL;
      c.drawImage(f.img, -box / 2, -box / 2, box, box);
      c.restore();
      return;
    }

    /* —— 兜底一：贴图还没到位时，先画一张极模糊的同形状缩略图 ——
       观感是「图正在慢慢变清晰」，而不是「图挂了」看到一堆卡通脸。
       这张缩略图是内联的 data URL（assets/naiwa/blur.js，约 8KB），不走网络。 */
    if (blurImg && blurCfg && blurCfg.cols > 0) {
      const idx = tier < blurCfg.cols ? tier : blurCfg.cols - 1;
      const box = (r * 2) / ASSET_FILL;
      const cell = blurCfg.cell;
      c.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in c) c.imageSmoothingQuality = 'high';
      c.drawImage(blurImg, idx * cell, 0, cell, cell, -box / 2, -box / 2, box, box);
      c.restore();
      return;
    }

    /* 缩略图还在解码（通常一两帧）：先留空，等它到位再画；
       否则会先闪一下下面兜底二的「圆形水果」，刷新时就是那一瞬间的圆水果。 */
    if (blurPending) { c.restore(); return; }

    /* —— 兜底二：连缩略图都没有（blur.js 被拦了）才画程序化的圆形水果 —— */
    /* 主体 */
    const g = c.createRadialGradient(-r * 0.34, -r * 0.40, r * 0.12, 0, 0, r * 1.12);
    g.addColorStop(0, f.c1);
    g.addColorStop(1, f.c2);
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();

    /* 奶蛙 v10 / 神奶蛙 的纹理 */
    if (tier === MAX_TIER) {
      c.save();
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.clip();
      c.strokeStyle = 'rgba(10,60,20,.30)';
      c.lineWidth = r * 0.13;
      for (let k = -2; k <= 2; k++) {
        c.beginPath();
        c.ellipse(k * r * 0.42, 0, r * 0.16, r * 1.05, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    } else if (tier === MAX_TIER - 1) {
      c.save();
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.clip();
      c.strokeStyle = 'rgba(20,110,45,.85)';
      c.lineWidth = r * 0.16;
      c.beginPath();
      c.arc(0, 0, r * 0.93, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    /* 描边 */
    c.lineWidth = Math.max(1.4, r * 0.055);
    c.strokeStyle = f.line;
    c.beginPath();
    c.arc(0, 0, r - c.lineWidth * 0.5, 0, Math.PI * 2);
    c.stroke();

    /* 高光 */
    c.beginPath();
    c.ellipse(-r * 0.34, -r * 0.40, r * 0.30, r * 0.19, -0.7, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,.55)';
    c.fill();

    /* 表情 */
    if (r >= 20) {
      const eyeR = r * 0.135;
      const eyeX = r * 0.33;
      const eyeY = -r * 0.06;

      c.fillStyle = 'rgba(46,32,24,.88)';
      c.beginPath(); c.arc(-eyeX, eyeY, eyeR, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc( eyeX, eyeY, eyeR, 0, Math.PI * 2); c.fill();

      c.fillStyle = 'rgba(255,255,255,.9)';
      c.beginPath(); c.arc(-eyeX - eyeR * 0.3, eyeY - eyeR * 0.35, eyeR * 0.34, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc( eyeX - eyeR * 0.3, eyeY - eyeR * 0.35, eyeR * 0.34, 0, Math.PI * 2); c.fill();

      c.beginPath();
      c.arc(0, r * 0.08, r * 0.20, 0.18 * Math.PI, 0.82 * Math.PI);
      c.lineWidth = Math.max(1.2, r * 0.055);
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(46,32,24,.72)';
      c.stroke();

      c.fillStyle = 'rgba(255,120,120,.30)';
      c.beginPath(); c.ellipse(-r * 0.56, r * 0.16, r * 0.16, r * 0.11, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse( r * 0.56, r * 0.16, r * 0.16, r * 0.11, 0, 0, Math.PI * 2); c.fill();
    } else {
      c.fillStyle = 'rgba(46,32,24,.85)';
      c.beginPath(); c.arc(-r * 0.3, -r * 0.06, r * 0.13, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc( r * 0.3, -r * 0.06, r * 0.13, 0, Math.PI * 2); c.fill();
    }

    c.restore();
  }

  function drawBoard() {
    /* 背景 */
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#fffaf0');
    bg.addColorStop(0.55, '#fff2dc');
    bg.addColorStop(1, '#ffe7c6');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    /* 顶部投放区高光 */
    const top = ctx.createLinearGradient(0, 0, 0, 190);
    top.addColorStop(0, 'rgba(255,255,255,.85)');
    top.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, 190);

    /* 内壁阴影 */
    ctx.save();
    ctx.strokeStyle = 'rgba(196,150,100,.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(WALL, 0);
    ctx.lineTo(WALL, H - WALL);
    ctx.lineTo(W - WALL, H - WALL);
    ctx.lineTo(W - WALL, 0);
    ctx.stroke();
    ctx.restore();

    /* 警戒线（冷静 / 贪婪改高度后脉冲闪一下） */
    const nowMs = performance.now();
    const danger = state.danger;
    const pulsing = state.dangerPulseUntil > nowMs;
    ctx.save();
    ctx.setLineDash([9, 9]);
    ctx.lineWidth = pulsing ? 3.5 : 2;
    ctx.strokeStyle = (danger || pulsing)
      ? 'rgba(255,72,72,' + (0.55 + 0.45 * Math.abs(Math.sin(nowMs / 140))) + ')'
      : 'rgba(226,152,120,.42)';
    ctx.beginPath();
    ctx.moveTo(WALL, state.dangerY);
    ctx.lineTo(W - WALL, state.dangerY);
    ctx.stroke();
    ctx.restore();
  }

  function drawBalls() {
    const now = performance.now();
    const balls = state.balls;
    const sorted = balls.slice().sort((a, b) => a.r - b.r);

    for (let i = 0; i < sorted.length; i++) {
      const b = sorted[i];
      if (b.dead) continue;

      /* 地面投影 */
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#7a4a1e';
      ctx.beginPath();
      ctx.ellipse(b.x, H - WALL - 1, b.r * 0.86, Math.max(3, b.r * 0.17), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      let scale = 1;
      if (b.popAt) {
        const t = (now - b.popAt) / 220;
        if (t < 1) scale = 1 + 0.28 * (1 - t);
        else b.popAt = 0;
      }
      if (b.kind === 'bomb') {
        drawBomb(b, now);
        continue;
      }
      const shape = b.sq > 0.004 ? { a: b.sqA, k: b.sq } : null;
      drawFruit(ctx, b.x, b.y, b.r, b.tier, b.angle, scale, shape);
      if (b.kind === 'golden') {
        /* 金奶蛙：流动的金色光环 + 两颗小星 */
        ctx.save();
        ctx.globalAlpha = 0.72 + 0.25 * Math.sin(now / 170);
        ctx.strokeStyle = '#ffd24a';
        ctx.lineWidth = Math.max(3, b.r * 0.12);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.94, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        starSparkle(b.x - b.r * 0.45, b.y - b.r * 0.5, Math.max(4, b.r * 0.24), now, 0);
        starSparkle(b.x + b.r * 0.4, b.y - b.r * 0.28, Math.max(3, b.r * 0.17), now, 1.7);
      }
    }
  }

  /* 四角星闪光（金奶蛙用） */
  function starSparkle(x, y, s, now, phase) {
    const k = 0.55 + 0.45 * Math.sin(now / 150 + phase);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s * k, s * k);
    ctx.fillStyle = 'rgba(255,240,170,.95)';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rr = i % 2 === 0 ? 1 : 0.36;
      const a = (Math.PI / 4) * i;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* 炸弹奶蛙：黑球 + 引信火花 + 倒计时环 */
  function drawBomb(b, now) {
    const r = b.r;
    const fuse = b.fuse === undefined ? 0 : b.fuse;
    const blink = fuse < 0.45 ? (Math.sin(now / 45) > 0 ? 0.9 : 0.2) : 0.35;
    ctx.save();
    ctx.translate(b.x, b.y);
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#5a5f6e');
    g.addColorStop(1, '#1c1f29');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 0.38, r * 0.22, r * 0.14, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c98b3a';
    ctx.lineWidth = Math.max(2.5, r * 0.12);
    ctx.beginPath();
    ctx.moveTo(r * 0.18, -r * 0.82);
    ctx.quadraticCurveTo(r * 0.55, -r * 1.15, r * 0.42, -r * 1.32);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,' + Math.round(120 + 100 * blink) + ',40,' + (0.55 + 0.45 * blink) + ')';
    ctx.beginPath();
    ctx.arc(r * 0.42, -r * 1.36, r * 0.2 + r * 0.1 * blink, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,80,' + (0.5 + 0.4 * Math.sin(now / 90)) + ')';
    ctx.lineWidth = Math.max(2, r * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, fuse) / 1.2);
    ctx.stroke();
    ctx.restore();
  }

  function drawAim() {
    if (state.over) return;
    const tier = state.pending;
    const r = FRUITS[tier].r;
    const [lo, hi] = aimLimit(tier);
    const x = clamp(state.aimX, lo, hi);
    const bob = Math.sin(performance.now() / 320) * 2.5;
    const ready = state.ready;

    /* 只有能投的时候才画落点辅助线 */
    if (ready) {
      ctx.save();
      ctx.setLineDash([5, 8]);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(200,140,90,.45)';
      ctx.beginPath();
      ctx.moveTo(x, DROP_Y + r + 4);
      ctx.lineTo(x, H - WALL);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = FRUITS[tier].c1;
      ctx.beginPath();
      ctx.arc(x, DROP_Y + bob, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* 冷却中也要画：淡一点表示“下一颗就是它、但还不能投”。
       不然这段时间棋盘上只剩右上角的“下一个”，很容易被当成当前这颗 */
    ctx.save();
    if (!ready) ctx.globalAlpha = 0.4;
    drawFruit(ctx, x, DROP_Y + bob, r, tier, 0, 1);
    ctx.restore();
  }

  function drawEffects(dt) {
    /* 粒子 */
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.vy += 1400 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.99;
      p.life -= p.decay * dt;
      if (p.life <= 0) { state.particles.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, p.life) * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* 飘分 */
    ctx.textAlign = 'center';
    for (let i = state.floats.length - 1; i >= 0; i--) {
      const f = state.floats[i];
      const big = !!f.big;
      f.y -= (big ? 24 : 46) * dt;
      f.life -= dt * (big ? 0.55 : 1.05);
      if (f.life <= 0) { state.floats.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, f.life * 1.4);
      ctx.font = big
        ? '900 40px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'
        : '700 20px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.lineWidth = big ? 9 : 4;
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = big ? '#e8342f' : '#f4623a';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    /* 顶棚下一颗预览 */
    drawTopPreview();
  }

  function drawTopPreview() {
    /* 棋盘右上角永远显示「下一个」——当前那颗在准星位置上画着，别搞混 */
    const tier = state.next;
    const r = 15;
    const x = W - WALL - 30;
    const y = 32;

    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.font = '600 11px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(150,110,80,.85)';
    ctx.fillText('下一个', x - r - 10, y);
    ctx.restore();

    drawFruit(ctx, x, y, r, tier, 0, 1);
  }

  /* 面板中的“下一个” */
  function drawNext() {
    const w = nextCanvas.width;
    const h = nextCanvas.height;
    nextCtx.setTransform(1, 0, 0, 1, 0, 0);
    nextCtx.clearRect(0, 0, w, h);
    const tier = state.next;
    const r = FRUITS[tier].r;
    const k = (Math.min(w, h) * 0.42) / r;
    drawFruit(nextCtx, w / 2, h / 2, r * k, tier, 0, 1);
  }

  /* ---------------------------------------------------------
   *  主循环
   * ------------------------------------------------------- */

  let last = performance.now();
  let acc = 0;
  const FIXED = 1 / 60;

  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;      // 切后台回来不要瞬移
    acc += dt;

    let guard = 0;
    while (acc >= FIXED && guard < 5) {
      update(FIXED);
      acc -= FIXED;
      guard++;
    }
    if (guard >= 5) acc = 0;

    render(dt);
    requestAnimationFrame(frame);
  }

  function update(dt) {
    /* 三选一弹窗打开：整局冻结（物理、冷却、越线计时、双生掉落都停） */
    if (state.paused) return;

    /* 清场命中定格：世界停一下，但画面照常重绘 */
    if (state.freeze > 0) { state.freeze = Math.max(0, state.freeze - dt); return; }

    if (state.over) return;          // 结束后冻结棋盘（粒子特效仍在 render 里继续）

    /* 分数到线：先发卡（可能拿到「不屈 / 复活折扣」），再继续判定 */
    if (state.pendingCards > 0) { openCardPick(); return; }

    if (!state.ready) {
      state.cooldown -= dt;
      if (state.cooldown <= 0) state.ready = true;
    }

    /* 连击窗口倒数：超时清空连击 */
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.comboTimer = 0;
        if (state.combo > 0) { state.combo = 0; paintCombo(false); }
      }
    }

    /* 必杀风暴 / 余震计时 */
    if (state.ultTimer > 0) {
      state.ultTimer -= dt;
      if (state.ultTimer <= 0) {
        state.ultTimer = 0;
        if (state.echoPending) {
          state.echoPending = false;
          state.echoTimer = 5;
          showToast('⚡ 余震', '5 秒内合成分数再 ×1.5', 'e');
        }
      }
    } else if (state.echoTimer > 0) {
      state.echoTimer -= dt;
      if (state.echoTimer <= 0) state.echoTimer = 0;
    }

    /* 延迟空投（双生掉落的补落） */
    if (state.airdropQueue.length) {
      for (let i = 0; i < state.airdropQueue.length; i++) state.airdropQueue[i].t -= dt;
      while (state.airdropQueue.length && state.airdropQueue[0].t <= 0) {
        const a = state.airdropQueue.shift();
        const [alo, ahi] = aimLimit(a.tier);
        state.balls.push(makeBall(clamp(a.x, alo, ahi), DROP_Y, a.tier, 0, 130));
        Sound.drop();
      }
    }

    /* 物理：子步细分，保证小水果不被穿透 */
    const sub = dt / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s++) stepPhysics(sub);

    /* 炸弹奶蛙引信（爆炸会清场，放在判负和发卡之前处理） */
    let bombs = null;
    for (let i = 0; i < state.balls.length; i++) {
      const b = state.balls[i];
      if (b.kind !== 'bomb' || b.dead) continue;
      b.fuse -= dt;
      if (b.fuse <= 0) { if (!bombs) bombs = []; bombs.push(b); }
    }
    if (bombs) {
      for (let i = 0; i < bombs.length; i++) explodeBomb(bombs[i]);
    }

    if (state.pendingCards > 0) { openCardPick(); return; }

    checkGameOver(dt);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.2);
  }

  function render(dt) {
    ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    ctx.clearRect(-40, -40, W + 80, H + 80);
    /* 震屏：强度随事件大小衰减，同时覆盖全部绘制（含棋盘） */
    if (state.shake > 0.01) {
      const mag = 13 * state.shake;
      ctx.translate((Math.random() * 2 - 1) * mag, (Math.random() * 2 - 1) * mag);
      state.shake = Math.max(0, state.shake - dt * 2.4);
    } else if (state.shake !== 0) {
      state.shake = 0;
    }

    drawBoard();
    drawBalls();
    drawAim();
    /* 定格期间把特效的 dt 也压成 0，让它跟世界一起停住 */
    drawEffects(state.freeze > 0 ? 0 : dt);

    if (state.flash > 0) {
      ctx.save();
      ctx.globalAlpha = state.flash * 0.35;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  /* ---------------------------------------------------------
   *  输入
   * ------------------------------------------------------- */

  function pointerToX(clientX) {
    const rect = canvas.getBoundingClientRect();
    return (clientX - rect.left) * (W / rect.width);
  }

  /* 触屏是「拖动瞄准、松手投放」——手指不会挡住落点，也方便微调；
     鼠标保持「移动瞄准、按下即投」的桌面手感。 */
  let touchAiming = false;

  /* v10 笑声（148 KB + 解码）不占首屏：等用户真正开始玩之后、浏览器空闲时再下载解码。
     首次交互只负责恢复 AudioContext（iOS Safari 要求）并把加载排进空闲队列。 */
  let v10Deferred = false;
  function scheduleV10Load() {
    if (v10Deferred || Sound.v10Buffer || Sound.v10Loading) return;
    v10Deferred = true;
    const run = () => Sound.loadV10();
    if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 3000 });
    else setTimeout(run, 1200);
  }

  /* 首次交互解锁音频：只挂在 iOS / 桌面都认的经典手势事件上（touchstart / touchend /
     mousedown / mouseup / click / keydown），不挂 pointerdown —— 因为解锁要在手势回调里
     new AudioContext()，而 PointerEvent 在 iOS 上不算手势，先在 pointerdown 里把上下文
     建出来反而会把它锁死。touchstart 一到就创建并解锁，手指松开落球时已经 running。 */
  ['touchstart', 'touchend', 'mousedown', 'mouseup', 'click', 'keydown'].forEach((type) => {
    window.addEventListener(type, () => {
      Sound.unlock();
      scheduleV10Load();
    }, { capture: true, passive: true });
  });

  /* 切后台 / 离开页面（含 bfcache 返回）时停掉还没笑完的 v10 笑声，避免回来时接着响 */
  window.addEventListener('pagehide', () => Sound.stopV10());
  document.addEventListener('visibilitychange', () => { if (document.hidden) Sound.stopV10(); });

  stage.addEventListener('pointermove', (e) => {
    if (state.over || state.paused) return;
    if (e.pointerType === 'touch' && !touchAiming) return;
    moveAim(pointerToX(e.clientX));
  });

  stage.addEventListener('pointerdown', (e) => {
    if (state.over || state.paused) return;
    moveAim(pointerToX(e.clientX));
    if (e.pointerType === 'touch') {
      touchAiming = true;
      /* 手指滑出棋盘也能收到 pointerup */
      if (stage.setPointerCapture) {
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      }
    } else {
      tryDrop();
    }
  });

  stage.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch') return;
    if (!touchAiming) return;
    touchAiming = false;
    if (state.over || state.paused) return;
    moveAim(pointerToX(e.clientX));
    tryDrop();
  });

  stage.addEventListener('pointercancel', () => { touchAiming = false; });

  stage.addEventListener('contextmenu', (e) => e.preventDefault());

  /* 在输入框里打字时不要抢按键 */
  function isTyping(e) {
    const t = e.target;
    if (!t) return false;
    const tag = (t.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || t.isContentEditable === true;
  }

  window.addEventListener('keydown', (e) => {
    if (isTyping(e)) return;
    if (document.querySelector('.modal.show')) return;   /* 作者/设置弹窗打开时不响应游戏按键 */

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      state.aimX = clamp(state.aimX - 14, WALL, W);
      e.preventDefault();
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      state.aimX = clamp(state.aimX + 14, WALL, W);
      e.preventDefault();
    } else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowDown') {
      /* 空格/回车只在局内投放；结束后不再用它们重开（免得手快连着开新局） */
      if (!state.over) { tryDrop(); e.preventDefault(); }
    } else if (e.code === 'KeyE') {
      if (!state.over && !state.paused) activateUlt(false);
      e.preventDefault();
    } else if (e.code === 'KeyR') {
      reset();
      e.preventDefault();
    }
  });

  /* ---------------------------------------------------------
   *  设置弹窗（音量滑条）
   * ------------------------------------------------------- */

  function paintVolume() {
    const pct = Math.round(Sound.volume * 100);
    if (volumeRange) {
      volumeRange.value = String(pct);
      volumeRange.style.setProperty('--fill', pct + '%');
      volumeRange.setAttribute('aria-valuetext', pct + '%');
    }
    if (volumeValue) volumeValue.textContent = pct + '%';
  }

  function openSettings() {
    if (!settingsModal) return;
    paintVolume();
    settingsModal.classList.add('show');
    settingsModal.setAttribute('aria-hidden', 'false');
  }

  function closeSettings() {
    if (!settingsModal) return;
    settingsModal.classList.remove('show');
    settingsModal.setAttribute('aria-hidden', 'true');
  }

  function saveVolume() {
    try {
      localStorage.setItem(VOLUME_KEY, String(Sound.volume));
      localStorage.removeItem(MUTE_KEY);
    } catch (e) { /* 隐私模式下忽略 */ }
  }

  if (settingsBtn) settingsBtn.addEventListener('click', openSettings);
  if (volumeRange) {
    volumeRange.addEventListener('input', () => {
      Sound.setVolume(parseInt(volumeRange.value, 10) / 100);
      paintVolume();
    });
    volumeRange.addEventListener('change', () => {
      saveVolume();
      if (Sound.volume > 0) Sound.merge(1);   /* 松手试听一下 */
    });
  }
  if (settingsModal) {
    settingsModal.addEventListener('click', (e) => { if (e.target === settingsModal) closeSettings(); });
    ['settingsClose', 'settingsOk'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', closeSettings);
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && settingsModal && settingsModal.classList.contains('show')) closeSettings();
  });

  paintVolume();   /* 首次同步滑条位置与百分比 */

  resetBtn.addEventListener('click', reset);
  restartBtn.addEventListener('click', reset);

  /* ---------------------------------------------------------
   *  素材加载
   * ------------------------------------------------------- */

  /* 贴图加载。三点很重要：
       1) 弱网下「一次没拉到」很常见，**不重试**的话玩家会一直看到兜底的程序化水果
          （一堆卡通脸），观感就是"图挂了"，所以失败要退避重试；
       2) 必须等 decode() 完成再拿去 drawImage，否则浏览器会画出还没解码完的半成品；
       3) 全部失败也不影响玩，只是回退成程序化水果。 */
  const SPRITE_RETRY = 3;      // 每个素材最多试几次

  let blurImg = null;          // 极模糊占位图（内联 data URL，秒到）
  let blurPending = false;     // 缩略图正在解码：这期间先别画「兜底二」的圆水果
  const blurCfg = window.FRUIT_BLUR || null;

  function loadBlur() {
    if (!blurCfg || !blurCfg.src) return;
    blurPending = true;
    const im = new Image();
    /* 解码完成（通常一两帧）就把「下一个」预览也重画一遍：
       以前这里只赋值不刷新，预览框会一直停在兜底二那个圆形水果上，
       直到贴图下载完才变 —— 刷新后第一秒看到「一张圆的水果」就是这个原因。 */
    im.onload = () => { blurImg = im; blurPending = false; refreshPreviews(); };
    im.onerror = () => { blurPending = false; refreshPreviews(); };
    im.src = blurCfg.src;
  }

  /* 贴图分级加载：
       · 开局只拉 v1–v6（索引 0–5：初始只会落 v1–v5，头几步合成的上限是 v6）；
       · 首帧之后趁浏览器空闲，再按等级从低到高补拉 v7–v9、v10 / 神奶蛙；
       · 真出现还没到位的等级时，makeBall 会立刻补拉那一张。 */
  function loadSprite(tier) {
    const f = FRUITS[tier];
    if (!f || !f.file || f.img || f.pending || f.failed) return;
    f.pending = true;
    f.tries = (f.tries || 0) + 1;
    const attempt = f.tries;
    const img = new Image();
    img.onload = () => {
      const ready = () => {
        f.pending = false;
        f.img = img;
        refreshPreviews();
      };
      if (img.decode) img.decode().then(ready, ready);
      else ready();
    };
    img.onerror = () => {
      if (attempt < SPRITE_RETRY) {
        /* 退避 + 抖动，避免一批图同时重试又同时失败；等待期间仍占位，防止重复发起 */
        const wait = 600 * Math.pow(2.4, attempt - 1) + Math.random() * 300;
        setTimeout(() => { f.pending = false; loadSprite(tier); }, wait);
        return;
      }
      f.pending = false;
      f.failed = true;               /* 重试耗尽：以后不再为这张图发请求，直接用程序化水果兜底 */
      if (window.console) console.warn('[danaiwa] 素材载入失败，已回退为程序化水果：' + f.file);
      refreshPreviews();
    };
    /* 重试时换一个带参地址，绕开浏览器对上次失败结果的缓存 */
    img.src = attempt > 1 ? (f.file + '?retry=' + attempt) : f.file;
  }

  function loadSprites() {
    for (let t = 0; t <= 5; t++) loadSprite(t);   /* v1–v6：开局就位 */
  }

  /* 空闲时把剩下的贴图补完：v7–v9 先来，v10 / 神奶蛙最大放最后。
     用 requestIdleCallback（不支持就 setTimeout），不跟首帧和首次交互抢带宽。 */
  function loadRestSprites() {
    const idle = window.requestIdleCallback
      ? (fn) => window.requestIdleCallback(fn, { timeout: 2000 })
      : (fn) => setTimeout(fn, 250);
    const rest = [6, 7, 8, 9, 10];
    let i = 0;
    const next = () => {
      if (i >= rest.length) return;
      loadSprite(rest[i++]);
      idle(next);
    };
    idle(next);
  }

  function refreshPreviews() {
    drawNext();
  }

  /* ---------------------------------------------------------
   *  旧版本提示弹窗（每次打开自动出现：HTML 里默认带 class="show"）
   *  · 可点右上角 ✕、「继续玩旧版」、空白处或 Esc 关闭；
   *  · 「前往新版本」按钮跳到新站点（同页跳转，避免 iOS 上被弹窗拦截）；
   *  · 三个按钮都是普通 <button>，boot 时 setupButtonHaptics() 会自动
   *    给它们盖上 iOS 触觉层 / Android 走点击震动委托，和游戏内按钮一致。
   * ------------------------------------------------------- */
  const LEGACY_NEW_URL = 'https://naiwagame.cc.cd/';

  function closeLegacyNotice() {
    const modal = document.getElementById('legacyModal');
    if (!modal) return;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
  }

  function bindLegacyNotice() {
    const modal = document.getElementById('legacyModal');
    if (!modal) return;
    const closeBtn = document.getElementById('legacyClose');
    const stayBtn = document.getElementById('legacyStay');
    const goBtn = document.getElementById('legacyGo');
    if (closeBtn) closeBtn.addEventListener('click', closeLegacyNotice);
    if (stayBtn) stayBtn.addEventListener('click', closeLegacyNotice);
    if (goBtn) goBtn.addEventListener('click', () => { window.location.href = LEGACY_NEW_URL; });
    modal.addEventListener('click', (e) => { if (e.target === modal) closeLegacyNotice(); });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('show')) closeLegacyNotice();
    });
  }

  /* ---------------------------------------------------------
   *  启动
   * ------------------------------------------------------- */

  function boot() {
    resizeCanvas();
    if (window.ResizeObserver) {
      new ResizeObserver(resizeCanvas).observe(stage);
    }
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 120));

    setupButtonHaptics();
    bindLegacyNotice();     // 旧版提示弹窗：绑定关闭 / 前往新版本
    paintVolume();

    /* 越线那一屏的两个按钮 */
    if (reviveBtn) reviveBtn.addEventListener('click', revive);
    if (giveUpBtn) giveUpBtn.addEventListener('click', settle);

    loadBlur();             // 占位图是内联的，尽早开始解码（解码完会重画预览，不闪圆水果）
    reset();
    loadSprites();          // 开局必用的 v1–v6 立即拉，到位后自动重画预览
    /* v7 以上等 load 事件之后再趁空闲补：不占关键路径，也不会把 load 事件一起拖慢
       （在 load 之前创建的图片会让 load 一直等它们加载完）。 */
    if (document.readyState === 'complete') loadRestSprites();
    else window.addEventListener('load', () => loadRestSprites(), { once: true });
    requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  /* 调试句柄（控制台可用）：__DNW__.state / .reset() / .drop() / .FRUITS / .render() */
  window.__DNW__ = { state, reset, revive, settle, gameOver, tryDrop, stepPhysics, update, FRUITS,
                     render, resizeCanvas, shapeOf, makeBall, paintRevives, addScore,
                     MAX_BONUS, REVIVE_STEP,
                     CARDS, cardThreshold, queueCards, drawCards, openCardPick, closeCardPick,
                     pickCard: onPickCard, skipCard: onSkipCard, paintBuffs, tidyBoard,
                     applyCard, clearSmallest, clearAboveDanger, upgradeBalls, dropBonusBall,
                     paintShield, queueAirdrop, showToast, paintCrit, rollDice,
                     bumpCombo, addCombo, comboMult, paintCombo, addEnergy, paintUlt, activateUlt,
                     spawnBomb, explodeBomb, makeGoldenLargest, onRerollCard, onBanToggle, onBanCard,
                     paintCardFoot,
                     blurReady: () => !!blurImg };
})();
