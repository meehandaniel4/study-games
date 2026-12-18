/* Finalium — a chem final study game.
   Modes: smart study, quiz (custom setup), boss fights, speed run, flashcards, match, missed ones, your own questions.
   Question sets live in sets/*.js and register themselves on window.STUDY_SETS. */
(function () {
  "use strict";
  const KEY = "studygames:v1";
  const $app = document.getElementById("app");

  // ---------- storage (same key as before, so saved progress carries over) ----------
  const DEF_CFG = { count: 10, types: { mc: true, tf: false, fill: false }, diff: { 1: true, 2: true, 3: true }, timer: 0, focus: "all", feedback: "each", order: "shuffle" };
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { S = {}; }
  S.xp = S.xp || 0; S.sets = S.sets || {}; S.custom = Array.isArray(S.custom) ? S.custom : [];
  S.cfg = Object.assign({}, DEF_CFG, S.cfg || {});
  S.cfg.types = Object.assign({}, DEF_CFG.types, S.cfg.types); S.cfg.diff = Object.assign({}, DEF_CFG.diff, S.cfg.diff);
  if (S.timed && !S.cfg.timer) S.cfg.timer = 20;
  S.badges = S.badges || {}; S.goal = S.goal || 30; S.day = S.day || { d: "", n: 0 }; S.streak = S.streak || { last: "", n: 0 };
  S.typedRight = S.typedRight || 0; S.muted = !!S.muted;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  // ---------- sets ----------
  const BUILT = window.STUDY_SETS || [];
  BUILT.forEach(s => {
    const e = new Set(((s.diff && s.diff.easy) || "").split(/\s+/)), h = new Set(((s.diff && s.diff.hard) || "").split(/\s+/));
    s.items.forEach(i => { i.d = i.d || (e.has(i.id) ? 1 : h.has(i.id) ? 3 : 2); });
  });
  const MINE = { id: "my-questions", title: "My own questions", custom: true, get items() { return S.custom; } };
  const allSets = () => BUILT.concat(MINE);
  if (!allSets().find(s => s.id === S.set)) S.set = BUILT[0] ? BUILT[0].id : MINE.id;
  const curSet = () => allSets().find(s => s.id === S.set) || BUILT[0];
  const setData = () => {
    const d = S.sets[S.set] = S.sets[S.set] || {};
    ["seen", "right", "missed", "box", "due", "bosses"].forEach(k => d[k] = d[k] || {});
    ["bestQuiz", "bestSpeed", "bestMatch", "played"].forEach(k => d[k] = d[k] || 0);
    if (!Array.isArray(d.topics)) d.topics = [];
    if (S.topic && S.topic !== "All" && !d.topics.length && S.set !== MINE.id) d.topics = [S.topic];
    const have = new Set(curSet().items.map(i => i.t || "General"));
    d.topics = d.topics.filter(t => have.has(t));
    if (!d.mig) { // older saves only had right/missed: turn them into study boxes
      Object.keys(d.right).forEach(id => { d.box[id] = d.right[id] >= 2 ? 3 : 2; d.due[id] = 0; });
      Object.keys(d.missed).forEach(id => { d.box[id] = 1; d.due[id] = 0; });
      d.mig = 1; save();
    }
    return d;
  };

  // ---------- helpers ----------
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pickOne = a => a[Math.floor(Math.random() * a.length)];
  const DNAME = { 1: "easy", 2: "medium", 3: "hard" };
  const allTopics = () => [...new Set(curSet().items.map(i => i.t || "General"))];
  const byId = id => curSet().items.find(i => i.id === id);
  const canFill = i => i.a.length <= 32;
  const level = xp => Math.floor(Math.sqrt(xp / 50)) + 1;
  const lvlFloor = l => 50 * (l - 1) * (l - 1);
  const ymd = (t = new Date()) => t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
  const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
  let timerId = null;
  const stopTimer = () => { if (timerId) { clearInterval(timerId); timerId = null; } };
  const ELS = "H Hydrogen,He Helium,Li Lithium,Be Beryllium,B Boron,C Carbon,N Nitrogen,O Oxygen,F Fluorine,Ne Neon,Na Sodium,Mg Magnesium,Al Aluminum,Si Silicon,P Phosphorus,S Sulfur,Cl Chlorine,Ar Argon,K Potassium,Ca Calcium,Sc Scandium,Ti Titanium,V Vanadium,Cr Chromium,Mn Manganese,Fe Iron,Co Cobalt,Ni Nickel,Cu Copper,Zn Zinc,Ga Gallium,Ge Germanium,As Arsenic,Se Selenium,Br Bromine,Kr Krypton,Rb Rubidium,Sr Strontium,Y Yttrium,Zr Zirconium,Nb Niobium,Mo Molybdenum,Tc Technetium,Ru Ruthenium,Rh Rhodium,Pd Palladium,Ag Silver,Cd Cadmium,In Indium,Sn Tin,Sb Antimony,Te Tellurium,I Iodine,Xe Xenon,Cs Cesium,Ba Barium,La Lanthanum,Ce Cerium,Pr Praseodymium,Nd Neodymium".split(",").map(s => s.split(" "));
  const elOf = l => ELS[Math.min(l, ELS.length) - 1];
  const tile = (num, sym, nm, cls, extra) => `<div class="el ${cls || ""}"><span class="num">${num}</span>${extra || ""}<span class="sym">${esc(sym)}</span>${nm ? `<span class="nm">${esc(nm)}</span>` : ""}</div>`;
  const ICON = {
    sound: `<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>`,
    mute: `<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>`,
    gear: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>`
  };
  const heart = full => `<svg viewBox="0 0 24 24"><path class="${full ? "full" : "gone"}" d="M12 21s-7.5-4.6-9.6-9.3C1 8.3 3 4.5 6.7 4.5c2.2 0 3.9 1.3 5.3 3 1.4-1.7 3.1-3 5.3-3C21 4.5 23 8.3 21.6 11.7 19.5 16.4 12 21 12 21z"/></svg>`;

  // ---------- sound (made on the fly, no files) ----------
  const Snd = (() => {
    let ctx;
    const get = () => {
      if (S.muted) return null;
      try { if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); } if (ctx.state === "suspended") ctx.resume(); } catch (e) { return null; }
      return ctx;
    };
    function tone(f, t0, dur, type, vol) {
      const c = get(); if (!c) return;
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
      o.type = type || "triangle"; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.16, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.03);
    }
    return {
      good(streak) { const b = 523 * Math.pow(1.0595, Math.min(streak || 0, 14)); tone(b, 0, 0.09); tone(b * 1.5, 0.07, 0.16); },
      bad() { tone(196, 0, 0.16, "square", 0.06); tone(147, 0.11, 0.24, "square", 0.06); },
      tick() { tone(1046, 0, 0.03, "square", 0.03); },
      tap() { tone(740, 0, 0.035, "sine", 0.05); },
      level() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.08, 0.22)); },
      hit(crit) { tone(crit ? 98 : 131, 0, 0.14, "sawtooth", 0.09); tone(crit ? 65 : 87, 0.05, 0.22, "sawtooth", 0.07); },
      ouch() { tone(311, 0, 0.12, "square", 0.07); tone(233, 0.1, 0.12, "square", 0.07); tone(156, 0.2, 0.3, "square", 0.07); },
      win() { [392, 523, 659, 784, 659, 1047].forEach((f, i) => tone(f, i * 0.1, 0.28)); },
      stamp() { tone(880, 0, 0.06, "square", 0.05); tone(1320, 0.06, 0.18, "triangle", 0.12); },
      unlock() { get(); }
    };
  })();
  document.addEventListener("touchstart", () => Snd.unlock(), { once: true, passive: true });
  document.addEventListener("mousedown", () => Snd.unlock(), { once: true });

  // ---------- confetti ----------
  const fx = document.getElementById("fx");
  function confetti(n) {
    if (!fx || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dpr = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
    fx.width = W * dpr; fx.height = H * dpr;
    let g = null; try { g = fx.getContext("2d"); } catch (e) {}
    if (!g) return; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cs = getComputedStyle(document.documentElement);
    const cols = ["--or", "--hl", "--blue", "--good", "--bad"].map(v => cs.getPropertyValue(v).trim() || "#f2542d");
    const P = Array.from({ length: n || 90 }, () => ({ x: W / 2 + (Math.random() - 0.5) * W * 0.4, y: H * 0.35, vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 13 - 4, r: Math.random() * 6, s: 5 + Math.random() * 6, c: pickOne(cols), sq: Math.random() < 0.5 }));
    let t = 0;
    (function frame() {
      g.clearRect(0, 0, W, H); t++;
      P.forEach(p => { p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += 0.12;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
        if (p.sq) g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); else { g.beginPath(); g.arc(0, 0, p.s / 2.4, 0, 7); g.fill(); }
        g.restore(); });
      if (t < 130) requestAnimationFrame(frame); else g.clearRect(0, 0, W, H);
    })();
  }

  // ---------- little UI bits ----------
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 1800);
  }
  function floatText(txt, el, cls) {
    if (!el) return;
    const r = el.getBoundingClientRect(), f = document.createElement("div");
    f.className = cls || "xpfloat"; f.textContent = txt;
    f.style.left = (r.left + r.width / 2 - 20) + "px"; f.style.top = (r.top - 6) + "px";
    document.body.appendChild(f); setTimeout(() => f.remove(), 950);
  }
  function addXp(n, el) {
    const before = level(S.xp); S.xp += n; save();
    if (el) floatText("+" + n, el);
    if (level(S.xp) > before) levelUp(level(S.xp));
  }
  function levelUp(l) {
    const [sym, nm] = elOf(l);
    Snd.level(); confetti(110);
    const o = document.createElement("div");
    o.className = "overlay";
    o.innerHTML = `<div class="lvup">${tile(l, sym, nm)}<div class="hand">you're ${esc(nm.toLowerCase())} now</div><div class="small mono">level ${l} · tap to keep going</div></div>`;
    o.onclick = () => o.remove(); document.body.appendChild(o);
    setTimeout(() => o.remove(), 2600);
  }
  const BADGES = [
    ["first", "1st", "first one right"], ["s10", "10x", "10 in a row"], ["perfect", "100", "perfect quiz"], ["typer", "abc", "10 typed answers"],
    ["speed20", "20+", "20 in a speed run"], ["boss", "KO", "beat a boss"], ["final", "Fi", "beat the final"], ["m50", "50", "50 mastered"],
    ["topic", "1/15", "a full topic"], ["goal", "goal", "daily goal"], ["d3", "3d", "3-day streak"], ["owl", "11pm", "late night cram"]
  ];
  function badge(id) {
    if (S.badges[id]) return; S.badges[id] = Date.now(); save();
    const b = BADGES.find(x => x[0] === id); if (!b) return;
    Snd.stamp();
    const s = document.createElement("div"); s.className = "stampin";
    s.innerHTML = `<b>new stamp</b><span>${esc(b[2])}</span>`;
    document.body.appendChild(s);
    setTimeout(() => { s.style.opacity = 0; }, 2200); setTimeout(() => s.remove(), 2700);
  }
  const streakDays = () => { const y = ymd(new Date(Date.now() - 864e5)); return S.streak.last === ymd() || S.streak.last === y ? S.streak.n : 0; };
  function tickDay() {
    const t = ymd();
    if (S.day.d !== t) S.day = { d: t, n: 0 };
    S.day.n++;
    if (S.streak.last !== t) {
      const y = ymd(new Date(Date.now() - 864e5));
      S.streak.n = S.streak.last === y ? S.streak.n + 1 : 1; S.streak.last = t;
      if (S.streak.n >= 3) badge("d3");
    }
    if (S.day.n === S.goal) { toast("daily goal done. keep going or go touch grass"); badge("goal"); }
    const h = new Date().getHours(); if (h >= 23 || h < 4) badge("owl");
  }
  // Study boxes: right answers push a question up and space it out; a miss drops it to box 1.
  const IV = [0, 5 * 60e3, 30 * 60e3, 4 * 3600e3, 24 * 3600e3, 3 * 24 * 3600e3];
  function record(item, ok) {
    const d = setData(), id = item.id, now = Date.now();
    d.seen[id] = (d.seen[id] || 0) + 1;
    if (ok) {
      d.right[id] = (d.right[id] || 0) + 1; delete d.missed[id];
      const b = Math.min(5, (d.box[id] || 0) + 1); d.box[id] = b; d.due[id] = now + IV[b];
      if (!S.badges.first) badge("first");
    } else { d.missed[id] = 1; d.box[id] = 1; d.due[id] = now; }
    tickDay(); save();
    if (ok && !S.badges.m50 && masteredCount() >= 50) badge("m50");
    if (ok && !S.badges.topic && item.t) { const tp = topicStats().find(t => t.t === item.t); if (tp && tp.m === tp.n) badge("topic"); }
  }
  const isMastered = (d, id) => (d.box[id] || 0) >= 3;
  const masteredCount = () => { const d = setData(); return curSet().items.filter(i => isMastered(d, i.id)).length; };
  function topicStats() {
    const d = setData(), m = {};
    curSet().items.forEach(i => { const t = i.t || "General"; m[t] = m[t] || { t, n: 0, m: 0 }; m[t].n++; if (isMastered(d, i.id)) m[t].m++; });
    return Object.values(m);
  }
  const dueCount = () => { const d = setData(), now = Date.now(); return curSet().items.filter(i => (d.box[i.id] || 0) > 0 && (d.due[i.id] || 0) <= now).length; };
  const topBar = (title, right, back) =>
    `<div class="top"><button class="back" data-go="${back || "home"}" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><div class="title">${esc(title)}</div>${right || ""}</div>`;

  // ---------- question pool from the setup ----------
  const activeTypes = () => { const t = Object.keys(S.cfg.types).filter(k => S.cfg.types[k]); return t.length ? t : ["mc"]; };
  function pool(opts) {
    const d = setData(), c = S.cfg, t = new Set(d.topics);
    let it = curSet().items.filter(i => (!t.size || t.has(i.t || "General")) && (curSet().custom || c.diff[i.d || 2]));
    if (c.focus === "new") it = it.filter(i => !isMastered(d, i.id));
    if (c.focus === "missed") it = it.filter(i => d.missed[i.id]);
    if (opts && opts.forType && activeTypes().length === 1 && activeTypes()[0] === "fill") it = it.filter(canFill);
    return it;
  }
  function distractors(item, n) {
    const out = (item.w || []).filter(w => w && w !== item.a).slice(0, n);
    if (out.length < n) {
      // borrow answers that look like this one: same topic, same kind (number or words), similar length
      const isNum = s => /^[\s~≈+\-−]*[\d.]/.test(s), num = isNum(item.a), L = item.a.length;
      const score = i => (i.t === item.t ? 4 : 0) + (isNum(i.a) === num ? 3 : 0) - Math.abs(Math.log((i.a.length + 2) / (L + 2))) * 2 + Math.random() * 1.5;
      const cand = curSet().items.filter(i => i.a !== item.a).map(i => [score(i), i.a]).sort((a, b) => b[0] - a[0]);
      for (const [, a] of cand) { if (out.length >= n) break; if (!out.includes(a)) out.push(a); }
    }
    return out;
  }
  function formatFor(item, types) {
    const ok = types.filter(t => t !== "fill" || canFill(item)).filter(t => t === "fill" || distractors(item, 1).length);
    return ok.length ? pickOne(ok) : "fill";
  }
  function orderItems(items) {
    const c = S.cfg, d = setData();
    if (c.order === "inorder") return items;
    if (c.order === "hardest") {
      const score = i => (d.box[i.id] || 0) * 2 + (d.missed[i.id] ? -10 : 0) + Math.random();
      return items.slice().sort((a, b) => score(a) - score(b));
    }
    return shuffle(items);
  }

  // ---------- typed answer checking ----------
  const SUP = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "⁺": "+", "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9", "−": "-", "–": "-", "×": "x", "·": "", "•": "x", "*": "x", "ᵖ": "p", "ᴴ": "h" };
  const norm = s => String(s).replace(/./g, c => SUP[c] !== undefined ? SUP[c] : c).toLowerCase().replace(/\s+/g, "").replace(/,/g, "").replace(/\^/g, "");
  const lettersOnly = s => norm(s).replace(/[^a-z0-9+\-.%]/g, "");
  function parseNum(s) {
    const m = norm(s).match(/^([+-]?\d*\.?\d+)(?:x10([+-]?\d+)|e([+-]?\d+))?(.*)$/);
    if (!m) return null;
    const exp = +(m[2] || m[3] || 0), v = parseFloat(m[1]) * Math.pow(10, exp);
    return { v, digits: m[1].replace(/^[+-]/, "").replace(".", "").replace(/^0+/, ""), rest: m[4] };
  }
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function checkTyped(item, typed) {
    if (!typed.trim()) return false;
    const ans = parseNum(item.a), you = parseNum(typed);
    if (ans && /^[a-z°%/.\-0-9()]*$/.test(ans.rest) && you) {
      const close = ans.v === 0 ? Math.abs(you.v) < 1e-12 : Math.abs(you.v - ans.v) / Math.abs(ans.v) < 0.002;
      if (!close) return false;
      return item.t !== "Measurement" || you.digits === ans.digits;
    }
    const alts = [item.a, item.a.split(" (")[0], (item.a.match(/\(([^)]+)\)/) || [])[1], ...(item.alt || [])].filter(Boolean).map(lettersOnly);
    const y = lettersOnly(typed);
    return alts.some(a => a === y || (a.length >= 6 && lev(a, y) <= Math.floor(a.length / 8)));
  }

  // ---------- home ----------
  function setupLine() {
    const d = setData(), c = S.cfg, n = pool({ forType: true }).length, all = allTopics();
    const topics = !d.topics.length || d.topics.length === all.length ? "all topics" : d.topics.length === 1 ? d.topics[0] : d.topics.length + " topics";
    const diffs = [1, 2, 3].filter(k => c.diff[k]);
    const tn = { mc: "multiple choice", tf: "true/false", fill: "typed" };
    const bits = [topics, curSet().custom || diffs.length === 3 ? "" : diffs.map(k => DNAME[k]).join(" + "), activeTypes().map(t => tn[t]).join(" + "),
      (c.count ? Math.min(c.count, n) : n) + " qs", c.timer ? c.timer + "s timer" : "", c.feedback === "end" ? "test mode" : "", { all: "", new: "not mastered", missed: "missed only" }[c.focus]].filter(Boolean);
    return `<b>quiz setup:</b> ${bits.map(esc).join(" · ")} <button class="linkbtn" data-go="setup">change</button>`;
  }
  function home() {
    stopTimer();
    const set = curSet(), d = setData(), lv = level(S.xp), [sym, nm] = elOf(lv), [nsym] = elOf(lv + 1);
    const pct = Math.min(100, Math.round(100 * (S.xp - lvlFloor(lv)) / (lvlFloor(lv + 1) - lvlFloor(lv))));
    const empty = !set.items.length, n = pool().length, missedN = Object.keys(d.missed).filter(byId).length, due = dueCount();
    const today = S.day.d === ymd() ? S.day.n : 0, sd = streakDays();
    let fin = "";
    if (S.finalDate) {
      const days = Math.round((new Date(S.finalDate + "T00:00") - new Date(ymd() + "T00:00")) / 864e5);
      fin = days > 1 ? `<button class="chip2 final" data-go="settings"><b>${days}</b> days til the final</button>` : days === 1 ? `<button class="chip2 final" data-go="settings">final is <b>tomorrow</b></button>` : days === 0 ? `<button class="chip2 final" data-go="settings">final is <b>today</b>. you got this</button>` : "";
    } else fin = `<button class="chip2" data-go="settings">set final date</button>`;
    const bossesWon = Object.keys(d.bosses).length, tps = topicStats();
    const mastered = masteredCount();
    const freshN = set.items.filter(i => !(d.box[i.id] > 0)).length;
    const smartSub = due ? `${due} to review${freshN ? " · " + freshN + " new" : ""}` : freshN ? `${freshN} you haven't tried yet` : "you've seen everything. keep it fresh";
    $app.innerHTML = `
      <div class="head">
        ${tile(119, "Fi", "Finalium", "logo", `<span class="mass">100.0</span>`)}
        <div class="headr">
          <div class="headtop">
            <div><div class="wordmark">Finalium</div><div class="tagline">chem final, but make it a game</div></div>
            <div class="icons">
              <button class="ib" id="mute" aria-label="${S.muted ? "Sound off" : "Sound on"}">${S.muted ? ICON.mute : ICON.sound}</button>
              <button class="ib" data-go="settings" aria-label="Settings">${ICON.gear}</button>
            </div>
          </div>
          <div class="lvrow">${tile(lv, sym, nm, "lvl")}
            <div class="xpwrap"><div class="xpline"><span>lvl ${lv} <b>${esc(nm.toLowerCase())}</b></span><span>${S.xp - lvlFloor(lv)}/${lvlFloor(lv + 1) - lvlFloor(lv)} → ${esc(nsym)}</span></div>
            <div class="bar"><i style="width:${pct}%"></i></div></div>
          </div>
        </div>
      </div>
      <div class="today">
        <div class="chip2"><span>today</span><b>${Math.min(today, 999)}/${S.goal}</b><div class="bar thin green"><i style="width:${Math.min(100, 100 * today / S.goal)}%"></i></div></div>
        <div class="chip2 ${sd ? "hot" : ""}"><b>${sd}</b> day streak</div>
        ${fin}
      </div>
      <div class="setrow"><span class="muted">studying</span><select class="setpick" id="setpick" aria-label="Question set">${allSets().map(s => `<option value="${s.id}" ${s.id === S.set ? "selected" : ""}>${esc(s.title)} (${s.items.length})</option>`).join("")}</select></div>
      ${empty ? `<div class="qcard" style="margin-top:16px"><div class="q">nothing here yet</div><div class="muted" style="margin:6px 0 0 24px">add your own questions and they work in every mode.</div></div>
        <button class="btn" data-go="editor">add questions</button>` : `
      <h2>modes <span class="note">start with smart study</span></h2>
      <div class="modes">
        <button class="el mode big c4" data-go="smart"><span class="num">01</span><span class="sym">Ss</span><div class="txt"><span class="nm">smart study</span><div class="sub">${esc(smartSub)}</div></div><span class="go">go →</span></button>
        <button class="el mode c2 ${n ? "" : "disabled"}" data-go="quiz"><span class="num">02</span><span class="sym">Qz</span><span class="nm">quiz</span><span class="sub">your setup</span></button>
        <button class="el mode c6" data-go="bosses"><span class="num">03</span><span class="sym">Bb</span><span class="nm">boss fights</span><span class="sub">${bossesWon}/${tps.length + 1} beaten</span></button>
        <button class="el mode c1 ${n ? "" : "disabled"}" data-go="speed"><span class="num">04</span><span class="sym">Sp</span><span class="nm">speed run</span><span class="sub">best ${d.bestSpeed}</span></button>
        <button class="el mode c3 ${n ? "" : "disabled"}" data-go="cards"><span class="num">05</span><span class="sym">Fc</span><span class="nm">flashcards</span><span class="sub">flip + sort</span></button>
        <button class="el mode c5 ${n ? "" : "disabled"}" data-go="match"><span class="num">06</span><span class="sym">Mt</span><span class="nm">match</span><span class="sub">${d.bestMatch ? "best " + d.bestMatch.toFixed(1) + "s" : "pair 'em up"}</span></button>
        <button class="el mode c7 ${missedN ? "" : "disabled"}" data-go="review"><span class="num">07</span><span class="sym">Ms</span><span class="nm">missed ones</span><span class="sub">${missedN ? missedN + " to fix" : "none rn"}</span></button>
      </div>
      <div class="setupline">${setupLine()}</div>
      <h2>by topic <span class="note">tap one to drill it</span></h2>
      <div class="topics">${tps.map(t => `<button class="trow ${t.m === t.n ? "done" : ""}" data-drill="${esc(t.t)}"><span class="tn">${esc(t.t)}</span><div class="bar thin green"><i style="width:${Math.round(100 * t.m / t.n)}%"></i></div><span class="tp">${t.m}/${t.n}</span></button>`).join("")}</div>
      <h2>stats</h2>
      <div class="stats">
        <div class="stat"><b>${Math.round(100 * mastered / set.items.length)}%</b><span>mastered</span></div>
        <div class="stat"><b>${d.bestQuiz}%</b><span>best quiz</span></div>
        <div class="stat"><b>${d.bestSpeed}</b><span>best speed</span></div>
        <div class="stat"><b>${d.played}</b><span>games</span></div>
      </div>`}
      <h2>stamps <span class="note">${Object.keys(S.badges).length}/${BADGES.length}</span></h2>
      <div class="stamps">${BADGES.map(b => `<div class="stamp ${S.badges[b[0]] ? "on" : ""}"><b>${esc(b[1])}</b>${esc(b[2])}</div>`).join("")}</div>
      <div class="foot"><button class="linkbtn" data-go="editor">my own questions${S.custom.length ? " (" + S.custom.length + ")" : ""}</button><span class="hand" style="font-size:18px">made for the chem final</span></div>`;
    document.getElementById("setpick").onchange = e => { S.set = e.target.value; save(); home(); };
    document.getElementById("mute").onclick = () => { S.muted = !S.muted; save(); if (!S.muted) Snd.tap(); home(); };
    $app.querySelectorAll("[data-drill]").forEach(b => b.onclick = () => smart(b.dataset.drill));
  }

  // ---------- settings ----------
  function settings() {
    stopTimer();
    const set = curSet();
    $app.innerHTML = topBar("settings") + `
      <h2>sound</h2>
      <div class="seg"><button data-snd="1" class="${S.muted ? "" : "on"}">on</button><button data-snd="0" class="${S.muted ? "on" : ""}">off</button></div>
      <h2>when's the final? <span class="note">for the countdown</span></h2>
      <input class="datein" type="date" id="fdate" value="${esc(S.finalDate || "")}">
      <h2>daily goal</h2>
      <div class="seg">${[10, 20, 30, 50, 100].map(g => `<button data-goal="${g}" class="${S.goal === g ? "on" : ""}">${g}</button>`).join("")}</div>
      <div class="muted small" style="margin-top:6px">questions a day. any mode counts.</div>
      <h2>progress</h2>
      <button class="btn ghost" id="reset">reset progress for ${esc(set.title)}</button>
      <div class="muted small" style="margin-top:8px">clears what you've mastered and missed in this set. your xp, level and stamps stay.</div>`;
    $app.querySelectorAll("[data-snd]").forEach(b => b.onclick = () => { S.muted = b.dataset.snd === "0"; save(); if (!S.muted) Snd.good(0); settings(); });
    $app.querySelectorAll("[data-goal]").forEach(b => b.onclick = () => { S.goal = +b.dataset.goal; save(); settings(); });
    document.getElementById("fdate").onchange = e => { S.finalDate = e.target.value || undefined; save(); toast(S.finalDate ? "countdown's on" : "countdown off"); };
    const rb = document.getElementById("reset");
    rb.onclick = () => {
      if (rb.dataset.armed) { const t = setData().topics; delete S.sets[S.set]; setData().topics = t; save(); toast("progress reset"); home(); return; }
      rb.dataset.armed = "1"; rb.textContent = "tap again to really reset";
      setTimeout(() => { if (rb.isConnected) { delete rb.dataset.armed; rb.textContent = "reset progress for " + set.title; } }, 4000);
    };
  }

  // ---------- setup ----------
  function setup() {
    stopTimer();
    const d = setData(), c = S.cfg, all = allTopics(), sel = new Set(d.topics.length ? d.topics : all);
    const counts = {}; curSet().items.forEach(i => { const t = i.t || "General"; counts[t] = (counts[t] || 0) + 1; });
    const seg = (key, opts, val) => `<div class="seg">${opts.map(([v, l]) => `<button data-k="${key}" data-v="${v}" class="${String(val) === String(v) ? "on" : ""}">${l}</button>`).join("")}</div>`;
    const tog = (group, k, label, on, sub) => `<button class="opt ${on ? "on" : ""}" data-g="${group}" data-v="${k}"><span class="box">${on ? "✓" : ""}</span><span>${label}${sub ? `<small>${sub}</small>` : ""}</span></button>`;
    $app.innerHTML = topBar("quiz setup", `<span class="pill" id="matchn"></span>`) + `
      <div class="muted small">quiz, speed run, flashcards and match all use this. it saves.</div>
      <h2>topics <span class="note" id="tcount">${sel.size}/${all.length}</span></h2>
      <div class="chips">${all.map(t => `<button class="chip ${sel.has(t) ? "on" : ""}" data-topic="${esc(t)}">${esc(t)} <span class="cnt">${counts[t]}</span></button>`).join("")}</div>
      <div class="btnrow2"><button class="mini" id="tall">all</button><button class="mini" id="tnone">clear</button></div>
      ${curSet().custom ? "" : `<h2>difficulty</h2><div class="opts three">${[1, 2, 3].map(k => tog("diff", k, DNAME[k], c.diff[k])).join("")}</div>`}
      <h2>question types</h2>
      <div class="opts">
        ${tog("types", "mc", "multiple choice", c.types.mc, "pick from 4")}
        ${tog("types", "tf", "true or false", c.types.tf, "is this answer right?")}
        ${tog("types", "fill", "type the answer", c.types.fill, "no choices. short answers only")}
      </div>
      <h2>which questions</h2>
      ${seg("focus", [["all", "all"], ["new", "not mastered"], ["missed", "missed"]], c.focus)}
      <h2>how many</h2>
      ${seg("count", [[5, "5"], [10, "10"], [20, "20"], [30, "30"], [0, "all"]], c.count)}
      <h2>timer per question</h2>
      ${seg("timer", [[0, "off"], [10, "10s"], [20, "20s"], [30, "30s"]], c.timer)}
      <h2>show answers</h2>
      ${seg("feedback", [["each", "after each"], ["end", "at the end (test)"]], c.feedback)}
      <h2>order</h2>
      ${seg("order", [["shuffle", "shuffled"], ["inorder", "in order"], ["hardest", "weakest first"]], c.order)}
      <button class="btn" id="start">start quiz</button>
      <button class="btn ghost" data-go="home">save + go back</button>`;
    const refresh = () => { const n = pool({ forType: true }).length; document.getElementById("matchn").textContent = n + " match"; const s = document.getElementById("start"); s.disabled = !n; };
    const writeTopics = () => { d.topics = sel.size === all.length ? [] : [...sel]; save(); };
    $app.querySelectorAll("[data-topic]").forEach(b => b.onclick = () => {
      const t = b.dataset.topic; sel.has(t) ? sel.delete(t) : sel.add(t); b.classList.toggle("on", sel.has(t));
      if (!sel.size) { sel.add(t); b.classList.add("on"); toast("keep at least one topic"); }
      writeTopics(); refresh(); document.getElementById("tcount").textContent = `${sel.size}/${all.length}`; Snd.tap();
    });
    document.getElementById("tall").onclick = () => { all.forEach(t => sel.add(t)); writeTopics(); setup(); };
    document.getElementById("tnone").onclick = () => { sel.clear(); sel.add(all[0]); writeTopics(); toast("now tap the ones you want"); setup(); };
    $app.querySelectorAll("[data-g]").forEach(b => b.onclick = () => {
      const g = c[b.dataset.g], v = b.dataset.v;
      g[v] = !g[v];
      if (!Object.values(g).some(Boolean)) { g[v] = true; toast("keep at least one"); }
      save(); Snd.tap(); setup();
    });
    $app.querySelectorAll("[data-k]").forEach(b => b.onclick = () => {
      const k = b.dataset.k, v = b.dataset.v; c[k] = /^\d+$/.test(v) ? +v : v; save(); Snd.tap();
      b.parentNode.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); refresh();
    });
    document.getElementById("start").onclick = () => startQuiz();
    refresh();
  }

  // ---------- quiz engine (quiz, smart study, missed ones) ----------
  function startQuiz() {
    const p = orderItems(pool({ forType: true }));
    if (!p.length) { toast("nothing matches your setup"); return setup(); }
    quiz(S.cfg.count ? p.slice(0, S.cfg.count) : p, { label: "quiz", kind: "quiz" });
  }
  function smartItems(topic) {
    const d = setData(), now = Date.now();
    let it = curSet().items;
    if (topic) it = it.filter(i => (i.t || "General") === topic);
    else { const t = new Set(d.topics); if (t.size) it = it.filter(i => t.has(i.t || "General")); }
    const box = i => d.box[i.id] || 0;
    const due = it.filter(i => box(i) > 0 && (d.due[i.id] || 0) <= now).sort((a, b) => box(a) - box(b) || (d.due[a.id] || 0) - (d.due[b.id] || 0));
    const fresh = shuffle(it.filter(i => !box(i))).sort((a, b) => (a.d || 2) - (b.d || 2));
    const later = it.filter(i => box(i) > 0 && (d.due[i.id] || 0) > now).sort((a, b) => box(a) - box(b) || d.due[a.id] - d.due[b.id]);
    const N = 15, out = due.slice(0, 10);
    for (const src of [fresh, due.slice(10), later]) for (const x of src) { if (out.length >= N) break; out.push(x); }
    return shuffle(out);
  }
  function smart(topic) {
    const items = smartItems(typeof topic === "string" ? topic : null);
    if (!items.length) { toast("no questions here"); return home(); }
    quiz(items, { label: typeof topic === "string" ? topic : "smart study", kind: "smart", topic: typeof topic === "string" ? topic : null });
  }
  function review() {
    const d = setData(), items = Object.keys(d.missed).map(byId).filter(Boolean);
    if (!items.length) { toast("nothing to fix. nice"); return home(); }
    quiz(shuffle(items), { label: "missed ones", kind: "review" });
  }
  const comboOf = s => s >= 10 ? 4 : s >= 6 ? 3 : s >= 3 ? 2 : 1;

  function quiz(items, o) {
    if (!items.length) return home();
    const c = S.cfg, smartMode = o.kind === "smart";
    const types = o.kind === "quiz" ? activeTypes() : null;
    const testMode = o.kind === "quiz" && c.feedback === "end", timer = o.kind === "quiz" ? c.timer : 0;
    const queue = items.slice(), again = {}, firstTry = {};
    const st = { i: 0, score: 0, streak: 0, best: 0, xp: 0, wrong: [], log: [] };
    const d0 = setData();
    const fmtOf = it => {
      if (types) return formatFor(it, types);
      if (smartMode && (d0.box[it.id] || 0) >= 2 && canFill(it) && Math.random() < 0.5) return "fill";
      return distractors(it, 1).length ? "mc" : "fill";
    };
    function show() {
      stopTimer(); window.scrollTo(0, 0);
      const it = queue[st.i], fmt = fmtOf(it), mult = comboOf(st.streak);
      let left = timer, tfShown = null, body = "";
      if (fmt === "mc") {
        body = `<div class="answers">${shuffle([it.a, ...distractors(it, 3)]).map((v, k) => `<button class="ans" data-val="${esc(v)}"><span class="k">${"ABCD"[k]}</span><span>${esc(v)}</span></button>`).join("")}</div>`;
      } else if (fmt === "tf") {
        tfShown = Math.random() < 0.5 ? it.a : pickOne(distractors(it, 3));
        body = `<div class="tfans"><small>is the answer</small>${esc(tfShown)}</div><div class="answers two"><button class="ans" data-val="true">true</button><button class="ans" data-val="false">false</button></div>`;
      } else {
        body = `<form id="fillf" class="fill"><input id="fillin" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="type it" enterkeyhint="done"><button class="btn" type="submit">check</button></form>
          <div class="muted small">tip: 2.6×10⁻² can be typed 2.6x10^-2. units are optional.</div>`;
      }
      const fmtLabel = { mc: "", tf: "true or false", fill: "type it" }[fmt];
      const again1 = again[it.id] ? " · round 2" : "";
      $app.innerHTML = topBar(o.label, `<span class="pill">${st.i + 1}/${queue.length}</span>`) + `
        <div class="hud">
          ${testMode ? `<span class="pill">test mode</span>` : `<span class="pill">${st.score} right</span><span class="pill combo ${mult > 1 ? "" : "off"}" id="combo">${mult > 1 ? "x" + mult + " combo" : "streak " + st.streak}</span>`}
          <span class="sp"></span>${left ? `<span class="pill timer" id="tm">${left}s</span>` : `<span class="pill" id="xpp">${st.xp} xp</span>`}
        </div>
        <div class="progress"><i style="width:${100 * st.i / queue.length}%"></i></div>
        <div class="qcard"><div class="tag">${esc(it.t || "General")}${curSet().custom ? "" : " · " + DNAME[it.d || 2]}${fmtLabel ? " · " + fmtLabel : ""}${again1}</div><div class="q">${esc(it.q)}</div></div>
        ${body}<div id="after"></div>`;
      let answered = false;
      if (fmt === "fill") {
        const inp = document.getElementById("fillin");
        setTimeout(() => inp.focus(), 60);
        document.getElementById("fillf").onsubmit = e => { e.preventDefault(); if (inp.value.trim()) finish(checkTyped(it, inp.value), inp.value, inp); };
      } else {
        $app.querySelectorAll(".ans").forEach(b => b.onclick = () => {
          const v = b.dataset.val, ok = fmt === "mc" ? v === it.a : (v === "true") === (tfShown === it.a);
          finish(ok, v, b);
        });
      }
      if (left) timerId = setInterval(() => {
        left--; const tm = document.getElementById("tm");
        if (tm) { tm.textContent = left + "s"; tm.classList.toggle("low", left <= 5); if (left <= 3 && left > 0) Snd.tick(); }
        if (left <= 0) finish(false, null);
      }, 1000);

      function finish(ok, val, el) {
        if (answered) return; answered = true; stopTimer();
        $app.querySelectorAll(".ans, #fillf button, #fillin").forEach(b => b.disabled = true);
        if (!testMode) {
          if (fmt === "mc") $app.querySelectorAll(".ans").forEach(b => b.classList.add(b.dataset.val === it.a ? "good" : b === el ? "bad" : "dim"));
          if (fmt === "tf") $app.querySelectorAll(".ans").forEach(b => { const r = (b.dataset.val === "true") === (tfShown === it.a); b.classList.add(r ? "good" : b === el ? "bad" : "dim"); });
          if (fmt === "fill") document.getElementById("fillin").classList.add(ok ? "good" : "bad");
        } else if (el && el.classList) el.classList.add("sel");
        apply(ok, false, el);
        st.log.push({ it, ok, val, fmt, tfShown });
        if (!ok && smartMode && (again[it.id] || 0) < 2) { again[it.id] = (again[it.id] || 0) + 1; queue.splice(Math.min(queue.length, st.i + 4), 0, it); }
        const after = document.getElementById("after");
        if (!testMode) {
          const verdict = val === null ? `<div class="verdict bad">time's up</div>` : ok ? `<div class="verdict good">${pickOne(["yep", "correct", "nailed it", "that's it", "yes"])}${st.streak >= 3 ? " · " + st.streak + " in a row" : ""}</div>` : `<div class="verdict bad">not quite</div>`;
          after.innerHTML = `<div class="explain">${verdict}${ok ? "" : `<div>answer: <span class="hl"><b>${esc(it.a)}</b></span></div>`}${it.x ? `<div style="margin-top:6px"><span class="why">why</span>${esc(it.x)}</div>` : ""}</div>` +
            (it.n ? `<div class="explain note"><span class="why">heads up</span>${esc(it.n)}</div>` : "") +
            (fmt === "fill" && !ok && val ? `<button class="btn ghost" id="override">i had it right, count it</button>` : "") +
            (smartMode && !ok ? `<div class="muted small" style="margin-top:8px">this one's coming back in a few.</div>` : "");
        }
        after.insertAdjacentHTML("beforeend", `<button class="btn" id="next">${st.i + 1 < queue.length ? "next" : "see results"}</button>`);
        const ov = document.getElementById("override");
        if (ov) ov.onclick = () => {
          st.wrong.pop(); st.log[st.log.length - 1].ok = true;
          if (smartMode && again[it.id]) { const k = queue.lastIndexOf(it); if (k > st.i) queue.splice(k, 1); again[it.id]--; }
          apply(true, true, ov); ov.remove(); document.getElementById("fillin").classList.replace("bad", "good"); toast("counted");
        };
        document.getElementById("next").onclick = () => { st.i++; st.i < queue.length ? show() : done(); };
        if (testMode) setTimeout(() => { const nx = document.getElementById("next"); if (nx) nx.click(); }, 350);
        else document.getElementById("next").scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      function apply(ok, fix, el) {
        record(it, ok);
        if (!(it.id in firstTry)) firstTry[it.id] = ok;
        if (ok) {
          if (!fix) st.streak++; st.score++; st.best = Math.max(st.best, st.streak);
          const m = comboOf(st.streak);
          const base = (fmt === "fill" ? 15 : fmt === "tf" ? 6 : 10) + ((it.d || 2) - 2) * 3;
          const gain = Math.max(3, Math.round(base * m));
          st.xp += gain; addXp(gain, testMode ? null : el);
          if (fmt === "fill" && !fix) { S.typedRight++; save(); if (S.typedRight >= 10) badge("typer"); }
          if (st.streak >= 10) badge("s10");
          if (!testMode) {
            Snd.good(st.streak);
            const cb = document.getElementById("combo");
            if (cb && m > 1) { cb.textContent = "x" + m + " combo"; cb.classList.remove("off"); cb.classList.remove("pop"); void cb.offsetWidth; cb.classList.add("pop"); }
            if ([3, 6, 10].includes(st.streak)) toast(st.streak === 10 ? "x4 combo. you're cooking" : `x${m} combo`);
            const xp = document.getElementById("xpp"); if (xp) xp.textContent = st.xp + " xp";
          } else Snd.tap();
        } else {
          st.streak = 0; st.wrong.push(it);
          testMode ? Snd.tap() : Snd.bad();
          const cb = document.getElementById("combo"); if (cb && !testMode) cb.textContent = "streak 0";
        }
      }
    }
    function done() {
      stopTimer(); window.scrollTo(0, 0);
      const d = setData(), uniq = Object.keys(firstTry).length, firstRight = Object.values(firstTry).filter(Boolean).length;
      const pct = Math.round(100 * firstRight / Math.max(1, uniq));
      d.played++;
      if (o.kind === "quiz" && items.length >= 10) { d.bestQuiz = Math.max(d.bestQuiz, pct); if (pct === 100) badge("perfect"); }
      save();
      if (pct >= 80) { confetti(pct === 100 ? 140 : 70); Snd.win(); }
      const line = pct === 100 ? "perfect. actually insane" : pct >= 90 ? "basically perfect" : pct >= 75 ? "solid. you know this" : pct >= 55 ? "not bad, keep going" : pct >= 30 ? "getting there" : "ok we go again";
      const fmtYour = l => l.val === null ? "no answer" : l.fmt === "tf" ? (l.val === "true" ? "true" : "false") + " for “" + l.tfShown + "”" : l.val;
      const missed = [...new Map(st.wrong.map(w => [w.id, w])).values()];
      $app.innerHTML = topBar(o.label + " · done") + `
        <div class="result"><div class="score">${firstRight}/${uniq}</div><div class="scribble">${line}</div>
        <div class="sub">${smartMode ? "first try" : pct + "%"}${testMode ? "" : " · best streak " + st.best} · +${st.xp} xp</div></div>
        ${smartMode ? `<div class="muted small" style="text-align:center;margin-top:6px">misses come back sooner. stuff you get right spaces out.</div>` : ""}
        ${testMode ? `<h2>every question</h2><div class="list">${st.log.map(l => `<div class="li ${l.ok ? "okli" : "badli"}">${esc(l.it.q)}<div class="a">${esc(l.it.a)}</div>${l.ok ? "" : `<div class="you">you: ${esc(fmtYour(l))}</div>`}${l.it.x && !l.ok ? `<div class="x">${esc(l.it.x)}</div>` : ""}</div>`).join("")}</div>`
        : missed.length ? `<h2>go over these <span class="note">${missed.length}</span></h2><div class="list">${missed.map(w => `<div class="li badli">${esc(w.q)}<div class="a">${esc(w.a)}</div>${w.x ? `<div class="x">${esc(w.x)}</div>` : ""}</div>`).join("")}</div>` : ""}
        <button class="btn" id="again">${smartMode ? "next round" : "again"}</button>
        ${missed.length && !smartMode ? `<button class="btn ghost" id="redo">retry the ${missed.length} i missed</button>` : ""}
        ${o.kind === "quiz" ? `<button class="btn ghost" data-go="setup">change setup</button>` : ""}
        <button class="btn ghost" data-go="home">home</button>`;
      document.getElementById("again").onclick = () => o.kind === "quiz" ? startQuiz() : o.kind === "review" ? review() : smart(o.topic || undefined);
      const r = document.getElementById("redo"); if (r) r.onclick = () => quiz(shuffle(missed), { label: "retry", kind: "review" });
    }
    show();
  }

  // ---------- boss fights ----------
  const BOSSES = {
    "Measurement": ["Sg", "Sig Fig Goblin", "counts your zeros. all of them."],
    "Matter": ["Ph", "Phase Shifter", "physical or chemical? it won't say."],
    "Atoms & Nuclear": ["Hl", "Half-Life", "gets half as scary every half-life."],
    "Periodic Table": ["Tb", "The Table", "118 boxes and it knows all of them."],
    "Periodic Trends": ["En", "Electronegativity", "steals electrons. and your confidence."],
    "Bonding": ["Bd", "Bond. Ionic Bond.", "shaken, not stirred."],
    "Naming": ["Nm", "Dr. Nomenclature", "names you can't pronounce."],
    "Reactions": ["Ub", "The Unbalanced", "refuses to conserve mass."],
    "Stoichiometry": ["Mo", "The Mole", "6.02 × 10²³ of them. all mad."],
    "Energy": ["Q", "The Calorimeter", "q = mcΔT and it's coming for you."],
    "Gases": ["Pv", "PV = nRT", "under a lot of pressure."],
    "Solutions": ["Pp", "The Precipitate", "crashes out when it gets cold."],
    "Acids & Bases": ["pH", "The pHantom", "drops your pH and your grade."],
    "Equilibrium": ["Lc", "Le Chatelier", "whatever you do, it shifts."],
    "Misc. Calculations": ["Mx", "Misc. Calc", "every unit in one problem."]
  };
  const FINAL = "__final";
  const bossInfo = t => t === FINAL ? ["Fi", "THE FINAL", "everything on the sheet. 3 hearts. good luck."] : BOSSES[t] || [t.slice(0, 2), t + " boss", "made from your own questions."];
  function bosses() {
    stopTimer();
    const d = setData(), tps = topicStats(), won = Object.keys(d.bosses).length;
    const row = (t, k) => { const [sym, nm, q] = bossInfo(t), w = d.bosses[t]; return `<button class="brow ${t === FINAL ? "final" : ""}" data-boss="${esc(t)}">${tile(k, sym, "")}<div class="bt"><div class="bn">${esc(nm)}</div><div class="bq">${esc(q)}</div></div>${w ? `<span class="won">beat ${w}/3</span>` : ""}</button>`; };
    $app.innerHTML = topBar("boss fights", `<span class="pill">${won}/${tps.length + 1}</span>`) + `
      <div class="muted small" style="margin-bottom:12px">you get 3 hearts. right answers hit the boss, combos hit harder, hard questions crit. a miss or running out of time costs a heart.</div>
      <div class="bosslist">${row(FINAL, 119)}${tps.map((t, k) => row(t.t, k + 1)).join("")}</div>`;
    $app.querySelectorAll("[data-boss]").forEach(b => b.onclick = () => fight(b.dataset.boss));
  }
  const bossSvg = (sym, num) => `<svg class="bossart" id="bossart" viewBox="0 0 110 110"><rect class="b-body" x="5" y="5" width="100" height="100" rx="8"/><text class="b-num" x="13" y="24">${num}</text>
    <g id="eyes"><circle class="b-eye" cx="38" cy="44" r="6"/><circle class="b-eye" cx="72" cy="44" r="6"/></g>
    <path class="b-brow" d="M26 30 L46 37 M84 30 L64 37"/><text class="b-sym" x="55" y="92" text-anchor="middle">${esc(sym)}</text></svg>`;
  function fight(topic) {
    stopTimer();
    const all = curSet().items, isFinal = topic === FINAL;
    let src = isFinal ? all.slice() : all.filter(i => (i.t || "General") === topic);
    if (!src.length) return bosses();
    if (isFinal) src = src.filter(i => (i.d || 2) >= 2).concat(src.filter(i => (i.d || 2) === 1).slice(0, 20));
    const [sym, nm, quip] = bossInfo(topic);
    const maxHp = isFinal ? 240 : Math.max(60, Math.min(120, src.length * 12));
    let hp = maxHp, hearts = 3, streak = 0, deck = shuffle(src), k = 0, xp = 0, missed = [];
    const T = 20;
    function paint() {
      const h = document.getElementById("hp"); if (h) { h.style.width = (100 * hp / maxHp) + "%"; document.getElementById("hpn").textContent = Math.max(0, Math.ceil(hp)) + " / " + maxHp; }
      const hs = document.getElementById("hearts"); if (hs) hs.innerHTML = [0, 1, 2].map(i => heart(i < hearts)).join("");
    }
    function show() {
      stopTimer();
      if (k >= deck.length) { deck = deck.concat(shuffle(src)); }
      const it = deck[k++], mult = streak >= 5 ? 2 : streak >= 3 ? 1.5 : 1;
      let left = T, answered = false;
      $app.innerHTML = topBar(isFinal ? "the final" : "boss fight", `<span class="pill timer" id="tm">${left}s</span>`, "bosses") + `
        <div class="arena">${bossSvg(sym, isFinal ? 119 : "")}
          <div class="bossmeta"><div class="bn">${esc(nm)}</div><div class="bq">${esc(quip)}</div>
          <div class="hpbar"><i id="hp"></i><span id="hpn"></span></div></div></div>
        <div class="hud"><div class="hearts" id="hearts"></div><span class="sp"></span><span class="pill combo ${mult > 1 ? "" : "off"}" id="combo">${mult > 1 ? "x" + mult + " dmg" : "streak " + streak}</span></div>
        <div class="qcard" id="qc"><div class="tag">${esc(it.t || "General")} · ${DNAME[it.d || 2]}</div><div class="q">${esc(it.q)}</div></div>
        <div class="answers">${shuffle([it.a, ...distractors(it, 3)]).map((v, i) => `<button class="ans" data-val="${esc(v)}"><span class="k">${"ABCD"[i]}</span><span>${esc(v)}</span></button>`).join("")}</div><div id="after"></div>`;
      paint();
      const go = (ok, el) => {
        if (answered) return; answered = true; stopTimer();
        $app.querySelectorAll(".ans").forEach(b => { b.disabled = true; b.classList.add(b.dataset.val === it.a ? "good" : b === el ? "bad" : "dim"); });
        record(it, ok);
        const art = document.getElementById("bossart");
        if (ok) {
          streak++;
          const m = streak >= 5 ? 2 : streak >= 3 ? 1.5 : 1, crit = (it.d || 2) === 3;
          const dmg = Math.round(({ 1: 8, 2: 11, 3: 15 }[it.d || 2]) * m * (crit ? 1.4 : 1));
          hp -= dmg; xp += 6; addXp(6);
          Snd.hit(crit); art.classList.remove("hit"); void art.getBoundingClientRect(); art.classList.add("hit");
          floatText((crit ? "crit -" : "-") + dmg, art, "dmg" + (crit ? " crit" : ""));
          if (streak >= 10) badge("s10");
        } else {
          streak = 0; hearts--; missed.push(it); Snd.ouch();
          const hs = document.getElementById("hearts"); hs.classList.remove("ouch"); void hs.offsetWidth; hs.classList.add("ouch");
        }
        paint();
        if (hp <= 0) return setTimeout(win, 650);
        if (hearts <= 0) return setTimeout(lose, 900);
        if (ok) setTimeout(show, 700);
        else {
          document.getElementById("after").innerHTML = `<div class="explain"><div class="verdict bad">${el ? "ouch" : "too slow"}</div><div>answer: <span class="hl"><b>${esc(it.a)}</b></span></div>${it.x ? `<div style="margin-top:6px"><span class="why">why</span>${esc(it.x)}</div>` : ""}</div><button class="btn" id="next">keep fighting</button>`;
          document.getElementById("next").onclick = show;
          document.getElementById("next").scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      };
      $app.querySelectorAll(".ans").forEach(b => b.onclick = () => go(b.dataset.val === it.a, b));
      timerId = setInterval(() => {
        left--; const tm = document.getElementById("tm");
        if (tm) { tm.textContent = left + "s"; tm.classList.toggle("low", left <= 5); if (left <= 3 && left > 0) Snd.tick(); }
        if (left <= 0) go(false, null);
      }, 1000);
    }
    function win() {
      stopTimer();
      const d = setData(); d.bosses[topic] = Math.max(d.bosses[topic] || 0, hearts); d.played++; save();
      const bonus = (isFinal ? 150 : 40) + hearts * 20; xp += bonus;
      document.getElementById("bossart").classList.add("dead");
      Snd.win(); confetti(isFinal ? 180 : 110);
      setTimeout(() => {
        addXp(bonus); badge("boss"); if (isFinal) badge("final");
        $app.innerHTML = topBar("boss down", "", "bosses") + `
          <div class="result"><div class="score">KO</div><div class="scribble">${isFinal ? "you beat the final. now do it for real" : esc(nm.toLowerCase()) + " is done"}</div>
          <div class="sub">${hearts}/3 hearts left · +${xp} xp</div></div>
          ${missed.length ? `<h2>it got you on <span class="note">${missed.length}</span></h2><div class="list">${missed.map(w => `<div class="li badli">${esc(w.q)}<div class="a">${esc(w.a)}</div></div>`).join("")}</div>` : ""}
          <button class="btn" data-go="bosses">pick another boss</button><button class="btn ghost" data-go="home">home</button>`;
      }, 850);
    }
    function lose() {
      stopTimer(); const d = setData(); d.played++; save();
      $app.innerHTML = topBar("you got got", "", "bosses") + `
        <div class="result"><div class="score">${Math.round(100 - 100 * Math.max(0, hp) / maxHp)}%</div><div class="scribble">so close. run it back</div>
        <div class="sub">damage dealt · +${xp} xp</div></div>
        <h2>study these first <span class="note">${missed.length}</span></h2>
        <div class="list">${missed.map(w => `<div class="li badli">${esc(w.q)}<div class="a">${esc(w.a)}</div>${w.x ? `<div class="x">${esc(w.x)}</div>` : ""}</div>`).join("")}</div>
        <button class="btn" id="rematch">rematch</button><button class="btn ghost" id="drill">drill this topic first</button><button class="btn ghost" data-go="bosses">bosses</button>`;
      document.getElementById("rematch").onclick = () => fight(topic);
      document.getElementById("drill").onclick = () => isFinal ? smart() : smart(topic);
    }
    show();
  }

  // ---------- speed run ----------
  function speed() {
    const items = shuffle(pool());
    if (!items.length) return home();
    const types = activeTypes().filter(t => t !== "fill");
    let i = 0, score = 0, left = 60, combo = 0, wrongs = 0;
    $app.innerHTML = topBar("speed run") + `
      <div class="result"><div class="score">60s</div><div class="scribble">how many can you get</div>
      <div class="sub">every 3 in a row = +3s · a miss = −2s</div></div>
      <button class="btn" id="go">start</button>`;
    document.getElementById("go").onclick = () => { timerId = setInterval(() => { left--; paint(); if (left <= 5 && left > 0) Snd.tick(); if (left <= 0) end(); }, 1000); show(); };
    function paint() {
      const tm = document.getElementById("tm"); if (!tm) return;
      tm.textContent = Math.max(0, left) + "s"; tm.classList.toggle("low", left <= 10);
    }
    function show() {
      const it = items[i % items.length];
      const fmt = types.length ? formatFor(it, types) : "mc";
      const tfShown = fmt === "tf" ? (Math.random() < 0.5 ? it.a : pickOne(distractors(it, 3))) : null;
      const btns = fmt === "tf" ? `<div class="tfans"><small>is the answer</small>${esc(tfShown)}</div><div class="answers two"><button class="ans" data-val="true">true</button><button class="ans" data-val="false">false</button></div>`
        : `<div class="answers">${shuffle([it.a, ...distractors(it, 3)]).map((v, k) => `<button class="ans" data-val="${esc(v)}"><span class="k">${"ABCD"[k]}</span><span>${esc(v)}</span></button>`).join("")}</div>`;
      $app.innerHTML = topBar("speed run") + `
        <div class="hud"><span class="pill" id="sc">${score} right</span><span class="pill combo ${combo >= 3 ? "" : "off"}">streak ${combo}</span><span class="sp"></span><span class="pill timer" id="tm">${left}s</span></div>
        <div class="qcard"><div class="tag">${esc(it.t || "General")}${fmt === "tf" ? " · true or false" : ""}</div><div class="q">${esc(it.q)}</div></div>${btns}`;
      paint();
      const rightOf = b => fmt === "tf" ? (b.dataset.val === "true") === (tfShown === it.a) : b.dataset.val === it.a;
      $app.querySelectorAll(".ans").forEach(b => b.onclick = () => {
        if (!timerId) return;
        const ok = rightOf(b);
        record(it, ok);
        b.classList.add(ok ? "good" : "bad");
        if (ok) { score++; combo++; addXp(5); Snd.good(combo); if (combo % 3 === 0) { left += 3; floatText("+3s", document.getElementById("tm")); } }
        else { combo = 0; wrongs++; left -= 2; Snd.bad(); floatText("−2s", document.getElementById("tm"), "dmg"); $app.querySelectorAll(".ans").forEach(x => { if (rightOf(x)) x.classList.add("good"); }); }
        $app.querySelectorAll(".ans").forEach(x => x.disabled = true);
        i++;
        setTimeout(() => { if (left > 0 && timerId) show(); else end(); }, ok ? 260 : 900);
      });
    }
    function end() {
      if (!timerId) return; stopTimer();
      const d = setData(), best = score > d.bestSpeed; d.played++;
      if (best) d.bestSpeed = score; save();
      if (score >= 20) badge("speed20");
      if (best && score) { Snd.win(); confetti(80); }
      $app.innerHTML = topBar("speed run") + `
        <div class="result"><div class="score">${score}</div><div class="scribble">${best && score ? "new best" : score >= 20 ? "fast" : "warm up done"}</div>
        <div class="sub">best ${d.bestSpeed} · ${wrongs} missed</div></div>
        <button class="btn" data-go="speed">again</button><button class="btn ghost" data-go="home">home</button>`;
    }
  }

  // ---------- flashcards ----------
  function cards() {
    let deck = orderItems(pool()), got = 0;
    if (S.cfg.count) deck = deck.slice(0, Math.max(S.cfg.count, 10));
    const total = deck.length;
    if (!total) return home();
    function show() {
      if (!deck.length) {
        setData().played++; save(); Snd.win();
        $app.innerHTML = topBar("flashcards") + `
          <div class="result"><div class="score">${total}</div><div class="scribble">deck cleared</div></div>
          <button class="btn" data-go="cards">shuffle + go again</button><button class="btn ghost" data-go="home">home</button>`;
        return;
      }
      const it = deck[0];
      $app.innerHTML = topBar("flashcards", `<span class="pill">${got}/${total}</span>`) + `
        <div class="progress"><i style="width:${100 * got / total}%"></i></div>
        <div class="flip" id="flip"><div class="inner">
          <div class="face front"><div class="tag">${esc(it.t || "General")}</div><div class="big">${esc(it.q)}</div><div class="hint">tap to flip</div></div>
          <div class="face back"><div class="big">${esc(it.a)}</div>${it.x ? `<div class="ex">${esc(it.x)}</div>` : ""}<div class="hint">tap to flip back</div></div>
        </div></div>
        <div class="btnrow"><button class="btn again" id="again">again</button><button class="btn got" id="got">got it</button></div>`;
      const f = document.getElementById("flip");
      f.onclick = () => { f.classList.toggle("on"); Snd.tap(); };
      document.getElementById("got").onclick = e => { record(it, true); addXp(3, e.currentTarget); Snd.good(0); deck.shift(); got++; show(); };
      document.getElementById("again").onclick = () => {
        record(it, false); deck.shift();
        deck.splice(Math.min(deck.length, 3 + Math.floor(Math.random() * 3)), 0, it); show();
      };
    }
    show();
  }

  // ---------- match ----------
  function match() {
    const cand = shuffle(pool().filter(i => i.q.length <= 70 && i.a.length <= 45));
    const picked = [], seenA = new Set();
    for (const it of cand) { if (!seenA.has(it.a)) { seenA.add(it.a); picked.push(it); } if (picked.length === 6) break; }
    if (picked.length < 3) { toast("not enough short questions in your setup for match"); return home(); }
    const tiles = shuffle([...picked.map(p => ({ k: p.id, side: "q", txt: p.q })), ...picked.map(p => ({ k: p.id, side: "a", txt: p.a }))]);
    let sel = null, left = picked.length, misses = 0;
    const t0 = performance.now();
    $app.innerHTML = topBar("match", `<span class="pill" id="mt">0.0s</span>`) + `
      <div class="muted small" style="margin-bottom:10px">tap a question, then its answer. answers are the blue ones. wrong pair = +1s.</div>
      <div class="grid">${tiles.map((t, n) => `<button class="tile ${t.side}" data-n="${n}">${esc(t.txt)}</button>`).join("")}</div>`;
    timerId = setInterval(() => { const m = document.getElementById("mt"); if (m) m.textContent = ((performance.now() - t0) / 1000).toFixed(1) + "s"; }, 100);
    $app.querySelectorAll(".tile").forEach(el => el.onclick = () => {
      const t = tiles[+el.dataset.n];
      if (!sel) { sel = el; el.classList.add("sel"); Snd.tap(); return; }
      if (sel === el) { el.classList.remove("sel"); sel = null; return; }
      const s = tiles[+sel.dataset.n];
      if (s.k === t.k && s.side !== t.side) {
        sel.classList.add("ok"); el.classList.add("ok"); record(byId(t.k), true); addXp(4); Snd.good(picked.length - left);
        sel = null; left--;
        if (!left) finish();
      } else {
        misses++; Snd.bad();
        const a = sel; a.classList.remove("sel"); a.classList.add("no"); el.classList.add("no");
        setTimeout(() => { a.classList.remove("no"); el.classList.remove("no"); }, 400);
        sel = null;
      }
    });
    function finish() {
      stopTimer();
      const secs = (performance.now() - t0) / 1000 + misses;
      const d = setData(), best = !d.bestMatch || secs < d.bestMatch; d.played++;
      if (best) d.bestMatch = secs; save();
      setTimeout(() => {
        if (best) { Snd.win(); confetti(70); }
        $app.innerHTML = topBar("match") + `
          <div class="result"><div class="score">${secs.toFixed(1)}s</div><div class="scribble">${best ? "new best" : "nice"}</div>
          <div class="sub">${misses ? plural(misses, "wrong pair") + " · " : ""}best ${d.bestMatch.toFixed(1)}s</div></div>
          <h2>the pairs</h2><div class="list">${picked.map(p => `<div class="li">${esc(p.q)}<div class="a">${esc(p.a)}</div></div>`).join("")}</div>
          <button class="btn" data-go="match">again</button><button class="btn ghost" data-go="home">home</button>`;
      }, 450);
    }
  }

  // ---------- my questions ----------
  function editor(editId) {
    stopTimer();
    const mine = S.custom, ed = editId ? mine.find(i => i.id === editId) : null;
    const topicsList = [...new Set(mine.map(i => i.t).filter(Boolean))];
    $app.innerHTML = topBar("my own questions", `<span class="pill">${mine.length}</span>`) + `
      <div class="muted small">these save on this phone and work in every mode. wrong answers are optional. if you skip them, the game borrows answers from your other questions.</div>
      <form id="qform" class="qform">
        <label>topic<input id="f_t" list="topiclist" maxlength="40" placeholder="e.g. unit 5" value="${esc(ed ? ed.t : (S.lastTopic || ""))}"></label>
        <datalist id="topiclist">${topicsList.map(t => `<option value="${esc(t)}">`).join("")}</datalist>
        <label>question<textarea id="f_q" rows="2" maxlength="300" required placeholder="what's the charge of a proton?">${esc(ed ? ed.q : "")}</textarea></label>
        <label>answer<input id="f_a" maxlength="120" required placeholder="positive (+1)" value="${esc(ed ? ed.a : "")}"></label>
        <label>wrong answers (optional, one per line)<textarea id="f_w" rows="3" maxlength="400" placeholder="negative\nneutral">${esc(ed ? (ed.w || []).join("\n") : "")}</textarea></label>
        <label>explanation (optional)<input id="f_x" maxlength="300" value="${esc(ed ? ed.x || "" : "")}"></label>
        <button class="btn" type="submit">${ed ? "save changes" : "add it"}</button>
        ${ed ? `<button class="btn ghost" type="button" id="cancel">cancel</button>` : ""}
      </form>
      <details class="bulk"><summary>paste a bunch at once</summary>
        <div class="muted small" style="margin:8px 0">one per line: <b>question | answer</b>, then wrong answers after more | marks if you want. they go in the topic above.</div>
        <textarea id="bulk" rows="6" placeholder="symbol for sodium | Na | So | S\nprotons in carbon | 6"></textarea>
        <button class="btn ghost" id="bulkadd" type="button">add these</button>
      </details>
      ${mine.length ? `<h2>yours</h2><div class="list">${mine.map(i => `<div class="li"><div class="muted small">${esc(i.t || "General")}</div>${esc(i.q)}<div class="a">${esc(i.a)}</div>
        <div class="lirow"><button class="mini" data-edit="${i.id}">edit</button><button class="mini danger" data-del="${i.id}">delete</button></div></div>`).join("")}</div>
        <button class="btn" id="playmine">study my questions</button>` : ""}`;
    const newId = () => "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    document.getElementById("qform").onsubmit = e => {
      e.preventDefault();
      const v = id => document.getElementById(id).value.trim();
      const q = v("f_q"), a = v("f_a");
      if (!q || !a) return toast("add a question and an answer");
      const w = v("f_w").split("\n").map(s => s.trim()).filter(s => s && s !== a).slice(0, 5);
      const item = { id: ed ? ed.id : newId(), t: v("f_t") || "General", q, a, w, x: v("f_x") || undefined };
      S.lastTopic = item.t;
      if (ed) mine[mine.indexOf(ed)] = item; else mine.push(item);
      save(); toast(ed ? "saved" : "added"); editor();
    };
    const c = document.getElementById("cancel"); if (c) c.onclick = () => editor();
    document.getElementById("bulkadd").onclick = () => {
      const t = document.getElementById("f_t").value.trim() || "General"; let n = 0;
      document.getElementById("bulk").value.split("\n").forEach(line => {
        const parts = line.split("|").map(s => s.trim()).filter(Boolean);
        if (parts.length >= 2) { mine.push({ id: newId(), t, q: parts[0].slice(0, 300), a: parts[1].slice(0, 120), w: parts.slice(2, 7) }); n++; }
      });
      if (!n) return toast("use question | answer on each line");
      S.lastTopic = t; save(); toast("added " + n); editor();
    };
    $app.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => editor(b.dataset.edit));
    $app.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
      if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "tap to confirm"; return; }
      S.custom = S.custom.filter(i => i.id !== b.dataset.del); save(); editor();
    });
    const pm = document.getElementById("playmine"); if (pm) pm.onclick = () => { S.set = MINE.id; save(); home(); };
  }

  // ---------- routing ----------
  const routes = { home, setup, settings, quiz: startQuiz, smart: () => smart(), bosses, speed, cards, match, review, editor: () => editor() };
  $app.addEventListener("click", e => {
    const g = e.target.closest("[data-go]");
    if (g && !g.classList.contains("disabled")) { stopTimer(); window.scrollTo(0, 0); routes[g.dataset.go](); }
  });
  home();
})();
