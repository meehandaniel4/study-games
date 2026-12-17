/* Study Games — custom setup, quiz (multiple choice / true-false / type the answer),
   speed round, flashcards, match, review missed, and your own questions.
   Question sets live in sets/*.js and register themselves on window.STUDY_SETS. */
(function () {
  "use strict";
  const KEY = "studygames:v1";
  const $app = document.getElementById("app");

  // ---------- storage ----------
  const DEF_CFG = { count: 10, types: { mc: true, tf: false, fill: false }, diff: { 1: true, 2: true, 3: true }, timer: 0, focus: "all", feedback: "each", order: "shuffle" };
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { S = {}; }
  S.xp = S.xp || 0; S.sets = S.sets || {}; S.custom = Array.isArray(S.custom) ? S.custom : [];
  S.cfg = Object.assign({}, DEF_CFG, S.cfg || {});
  S.cfg.types = Object.assign({}, DEF_CFG.types, S.cfg.types); S.cfg.diff = Object.assign({}, DEF_CFG.diff, S.cfg.diff);
  if (S.timed && !S.cfg.timer) S.cfg.timer = 20; // carry over the old timer switch
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  // ---------- sets ----------
  const BUILT = window.STUDY_SETS || [];
  BUILT.forEach(s => {
    const e = new Set(((s.diff && s.diff.easy) || "").split(/\s+/)), h = new Set(((s.diff && s.diff.hard) || "").split(/\s+/));
    s.items.forEach(i => { i.d = i.d || (e.has(i.id) ? 1 : h.has(i.id) ? 3 : 2); });
  });
  const MINE = { id: "my-questions", title: "My Questions", emoji: "✏️", custom: true, get items() { return S.custom; } };
  const allSets = () => BUILT.concat(MINE);
  if (!allSets().find(s => s.id === S.set)) S.set = BUILT[0] ? BUILT[0].id : MINE.id;
  const curSet = () => allSets().find(s => s.id === S.set) || BUILT[0];
  const setData = () => {
    const d = S.sets[S.set] = S.sets[S.set] || {};
    ["seen", "right", "missed"].forEach(k => d[k] = d[k] || {});
    ["bestQuiz", "bestSpeed", "bestMatch", "played"].forEach(k => d[k] = d[k] || 0);
    if (!Array.isArray(d.topics)) d.topics = [];
    if (S.topic && S.topic !== "All" && !d.topics.length && S.set !== MINE.id) d.topics = [S.topic]; // old single-topic setting
    const have = new Set(curSet().items.map(i => i.t || "General"));
    d.topics = d.topics.filter(t => have.has(t)); // drop topics a set no longer has
    return d;
  };

  // ---------- helpers ----------
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pickOne = a => a[Math.floor(Math.random() * a.length)];
  const DNAME = { 1: "Easy", 2: "Medium", 3: "Hard" };
  const allTopics = () => [...new Set(curSet().items.map(i => i.t || "General"))];
  const byId = id => curSet().items.find(i => i.id === id);
  const canFill = i => i.a.length <= 32;
  const level = xp => Math.floor(Math.sqrt(xp / 50)) + 1;
  const lvlFloor = l => 50 * (l - 1) * (l - 1);
  let timerId = null;
  const stopTimer = () => { if (timerId) { clearInterval(timerId); timerId = null; } };
  const vibrate = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

  // The pool of questions that match the saved setup (topics, difficulty, focus).
  function pool(opts) {
    const d = setData(), c = S.cfg, t = new Set(d.topics);
    let it = curSet().items.filter(i => (!t.size || t.has(i.t || "General")) && (curSet().custom || c.diff[i.d || 2]));
    if (c.focus === "new") it = it.filter(i => !d.right[i.id]);
    if (c.focus === "missed") it = it.filter(i => d.missed[i.id]);
    if (opts && opts.forType && activeTypes().length === 1 && activeTypes()[0] === "fill") it = it.filter(canFill);
    return it;
  }
  const activeTypes = () => { const t = Object.keys(S.cfg.types).filter(k => S.cfg.types[k]); return t.length ? t : ["mc"]; };

  // Wrong choices: the item's own, topped up with other answers from the set.
  function distractors(item, n) {
    const out = (item.w || []).filter(w => w && w !== item.a).slice(0, n);
    if (out.length < n) {
      const all = curSet().items, same = all.filter(i => i.t === item.t), other = all;
      for (const src of [shuffle(same), shuffle(other)]) for (const i of src) {
        if (out.length >= n) break;
        if (i.a !== item.a && !out.includes(i.a)) out.push(i.a);
      }
    }
    return out;
  }
  // Decide the format for one question, given the types switched on.
  function formatFor(item, types) {
    const ok = types.filter(t => t !== "fill" || canFill(item)).filter(t => t === "fill" || distractors(item, 1).length);
    return ok.length ? pickOne(ok) : "fill";
  }

  // ---------- answer checking for "type the answer" ----------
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
    if (ans && /^[a-z°%/.\-0-9()]*$/.test(ans.rest) && you) { // numeric answer (units optional)
      const close = ans.v === 0 ? Math.abs(you.v) < 1e-12 : Math.abs(you.v - ans.v) / Math.abs(ans.v) < 0.002;
      if (!close) return false;
      return item.t !== "Measurement" || you.digits === ans.digits; // sig figs matter for measurement
    }
    const alts = [item.a, item.a.split(" (")[0], (item.a.match(/\(([^)]+)\)/) || [])[1], ...(item.alt || [])].filter(Boolean).map(lettersOnly);
    const y = lettersOnly(typed);
    return alts.some(a => a === y || (a.length >= 6 && lev(a, y) <= Math.floor(a.length / 8)));
  }

  // ---------- small UI bits ----------
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 1600);
  }
  function addXp(n) {
    const before = level(S.xp); S.xp += n; save();
    if (level(S.xp) > before) toast("⬆️ Level " + level(S.xp) + "!");
  }
  function record(item, ok) {
    const d = setData();
    d.seen[item.id] = (d.seen[item.id] || 0) + 1;
    if (ok) { d.right[item.id] = (d.right[item.id] || 0) + 1; delete d.missed[item.id]; }
    else d.missed[item.id] = 1;
    save();
  }
  const mastery = () => {
    const d = setData(), it = curSet().items;
    return it.length ? Math.round(100 * it.filter(i => d.right[i.id]).length / it.length) : 0;
  };
  const topBar = (title, right, back) =>
    `<div class="top"><button class="back" data-go="${back || "home"}" aria-label="Back">‹</button><div class="title">${esc(title)}</div>${right || ""}</div>`;
  function setupSummary() {
    const d = setData(), c = S.cfg, n = pool({ forType: true }).length, all = allTopics();
    const topics = !d.topics.length || d.topics.length === all.length ? "All topics" : d.topics.length === 1 ? d.topics[0] : d.topics.length + " topics";
    const diffs = [1, 2, 3].filter(k => c.diff[k]); const dtxt = diffs.length === 3 ? "All levels" : diffs.map(k => DNAME[k]).join(" + ");
    const tn = { mc: "Multiple choice", tf: "True/false", fill: "Type it" }; const types = activeTypes().map(t => tn[t]).join(" + ");
    const focus = { all: "", new: "Not mastered yet", missed: "Only missed" }[c.focus];
    return [topics, curSet().custom ? "" : dtxt, types, (c.count ? Math.min(c.count, n) : n) + " questions", c.timer ? c.timer + "s timer" : "No timer", focus].filter(Boolean)
      .map(x => `<span class="tagpill">${esc(x)}</span>`).join("") + `<div class="muted small" style="margin-top:8px">${n} question${n === 1 ? "" : "s"} match your setup</div>`;
  }

  // ---------- home ----------
  function home() {
    stopTimer();
    const set = curSet(), d = setData(), lv = level(S.xp);
    const pct = Math.min(100, Math.round(100 * (S.xp - lvlFloor(lv)) / (lvlFloor(lv + 1) - lvlFloor(lv))));
    const missedN = Object.keys(d.missed).filter(byId).length, n = pool().length, empty = !set.items.length;
    $app.innerHTML = `
      <div class="hero">
        <div><h1>Study Games</h1><div class="muted">${set.emoji || "📚"} ${esc(set.title)} · ${set.items.length} questions</div></div>
        <div class="lvl"><b>Lv ${lv}</b><span>${S.xp} XP</span></div>
      </div>
      <div class="xpbar"><i style="width:${pct}%"></i></div>
      <select class="setpick" id="setpick">${allSets().map(s => `<option value="${s.id}" ${s.id === S.set ? "selected" : ""}>${s.emoji || "📚"} ${esc(s.title)} (${s.items.length})</option>`).join("")}</select>
      ${empty ? `<div class="qcard" style="margin-top:16px"><div class="q">No questions here yet</div><div class="muted" style="margin-top:6px">Add your own questions and they'll show up in every game mode.</div></div>
        <button class="btn" data-go="editor">✏️ Add questions</button>` : `
      <div class="setup">
        <div class="row"><b>Your setup</b><button class="mini" data-go="setup">⚙️ Customize</button></div>
        <div class="tags">${setupSummary()}</div>
      </div>
      <div class="modes">
        <button class="mode ${n ? "" : "disabled"}" data-go="quiz"><span class="ic">🎯</span><b>Quiz</b><small>Your setup, with streaks and explanations</small></button>
        <button class="mode ${n ? "" : "disabled"}" data-go="speed"><span class="ic">⚡</span><b>Speed Round</b><small>60 seconds. Answer as many as you can</small></button>
        <button class="mode ${n ? "" : "disabled"}" data-go="cards"><span class="ic">🃏</span><b>Flashcards</b><small>Flip, then sort into got it / again</small></button>
        <button class="mode ${n ? "" : "disabled"}" data-go="match"><span class="ic">🧩</span><b>Match</b><small>Pair questions with answers, fast</small></button>
        <button class="mode wide ${missedN ? "" : "disabled"}" data-go="review"><span class="ic">🔁</span><div><b>Review Missed</b><br><small>${missedN ? missedN + " question" + (missedN === 1 ? "" : "s") + " to fix" : "Nothing missed yet. Nice."}</small></div></button>
      </div>
      ${n ? "" : `<div class="muted small" style="margin-top:10px">No questions match your setup. Tap Customize to widen it.</div>`}
      <h2>Your progress</h2>
      <div class="stats">
        <div class="stat"><b>${mastery()}%</b><span>Mastered</span></div>
        <div class="stat"><b>${d.bestQuiz}%</b><span>Best quiz</span></div>
        <div class="stat"><b>${d.bestSpeed}</b><span>Best speed</span></div>
      </div>
      <div class="stats" style="margin-top:10px;grid-template-columns:1fr 1fr">
        <div class="stat"><b>${d.bestMatch ? d.bestMatch.toFixed(1) + "s" : "—"}</b><span>Fastest match</span></div>
        <div class="stat"><b>${d.played}</b><span>Games played</span></div>
      </div>`}
      <button class="btn ghost" data-go="editor" style="margin-top:18px">✏️ My Questions${S.custom.length ? " (" + S.custom.length + ")" : ""}</button>
      <div class="foot"><button class="linkbtn" id="reset">Reset progress for this set</button></div>`;
    const sp = document.getElementById("setpick");
    sp.onchange = () => { S.set = sp.value; save(); home(); };
    const rb = document.getElementById("reset");
    rb.onclick = () => {
      if (rb.dataset.armed) { const t = setData().topics; delete S.sets[S.set]; setData().topics = t; save(); toast("Progress reset"); home(); return; }
      rb.dataset.armed = "1"; rb.textContent = "Tap again to reset " + set.title;
      setTimeout(() => { if (rb.isConnected) { delete rb.dataset.armed; rb.textContent = "Reset progress for this set"; } }, 4000);
    };
  }

  // ---------- setup ----------
  function setup() {
    stopTimer();
    const d = setData(), c = S.cfg, all = allTopics(), sel = new Set(d.topics.length ? d.topics : all);
    const counts = {}; curSet().items.forEach(i => { const t = i.t || "General"; counts[t] = (counts[t] || 0) + 1; });
    const seg = (key, opts, val) => `<div class="seg">${opts.map(([v, l]) => `<button data-k="${key}" data-v="${v}" class="${String(val) === String(v) ? "on" : ""}">${l}</button>`).join("")}</div>`;
    const tog = (group, k, label, on, sub) => `<button class="opt ${on ? "on" : ""}" data-g="${group}" data-v="${k}"><span class="box">${on ? "✓" : ""}</span><span>${label}${sub ? `<small>${sub}</small>` : ""}</span></button>`;
    $app.innerHTML = topBar("Customize", `<span class="pill" id="matchn"></span>`) + `
      <h2>Topics <span class="muted small">(${sel.size}/${all.length})</span></h2>
      <div class="chips wrap">${all.map(t => `<button class="chip ${sel.has(t) ? "on" : ""}" data-topic="${esc(t)}">${esc(t)} <span class="cnt">${counts[t]}</span></button>`).join("")}</div>
      <div class="btnrow2"><button class="mini" id="tall">Select all</button><button class="mini" id="tnone">Clear</button></div>
      ${curSet().custom ? "" : `<h2>Difficulty</h2><div class="opts three">${[1, 2, 3].map(k => tog("diff", k, DNAME[k], c.diff[k])).join("")}</div>`}
      <h2>Question types</h2>
      <div class="opts">
        ${tog("types", "mc", "Multiple choice", c.types.mc, "Pick from 4 answers")}
        ${tog("types", "tf", "True or false", c.types.tf, "Is this answer right?")}
        ${tog("types", "fill", "Type the answer", c.types.fill, "Short answers only, no choices")}
      </div>
      <h2>Which questions</h2>
      ${seg("focus", [["all", "All"], ["new", "Not mastered"], ["missed", "Missed"]], c.focus)}
      <h2>How many</h2>
      ${seg("count", [[5, "5"], [10, "10"], [20, "20"], [30, "30"], [0, "All"]], c.count)}
      <h2>Timer per question</h2>
      ${seg("timer", [[0, "Off"], [10, "10s"], [20, "20s"], [30, "30s"]], c.timer)}
      <h2>Show answers</h2>
      ${seg("feedback", [["each", "After each"], ["end", "At the end"]], c.feedback)}
      <h2>Order</h2>
      ${seg("order", [["shuffle", "Shuffled"], ["inorder", "In order"], ["hardest", "Weakest first"]], c.order)}
      <button class="btn" id="start">Start quiz</button>
      <button class="btn ghost" data-go="home">Save and go back</button>`;
    const refresh = () => { const n = pool({ forType: true }).length; document.getElementById("matchn").textContent = n + " match"; document.getElementById("start").disabled = !n; document.getElementById("start").style.opacity = n ? 1 : .4; };
    const writeTopics = () => { d.topics = sel.size === all.length ? [] : [...sel]; save(); };
    $app.querySelectorAll("[data-topic]").forEach(b => b.onclick = () => {
      const t = b.dataset.topic; sel.has(t) ? sel.delete(t) : sel.add(t); b.classList.toggle("on", sel.has(t));
      if (!sel.size) { sel.add(t); b.classList.add("on"); toast("Keep at least one topic"); }
      writeTopics(); refresh(); $app.querySelector("h2 .muted").textContent = `(${sel.size}/${all.length})`;
    });
    document.getElementById("tall").onclick = () => { all.forEach(t => sel.add(t)); writeTopics(); setup(); };
    document.getElementById("tnone").onclick = () => { sel.clear(); sel.add(all[0]); writeTopics(); toast("Now tap the topics you want"); setup(); };
    $app.querySelectorAll("[data-g]").forEach(b => b.onclick = () => {
      const g = c[b.dataset.g], v = b.dataset.v;
      g[v] = !g[v];
      if (!Object.values(g).some(Boolean)) { g[v] = true; toast("Keep at least one"); }
      save(); setup();
    });
    $app.querySelectorAll("[data-k]").forEach(b => b.onclick = () => {
      const k = b.dataset.k, v = b.dataset.v; c[k] = /^\d+$/.test(v) ? +v : v; save();
      b.parentNode.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); refresh();
    });
    document.getElementById("start").onclick = () => startQuiz();
    refresh();
  }

  // ---------- quiz ----------
  function orderItems(items) {
    const c = S.cfg, d = setData();
    if (c.order === "inorder") return items;
    if (c.order === "hardest") {
      const score = i => (d.missed[i.id] ? -10 : 0) + (d.right[i.id] || 0) - (d.seen[i.id] ? 0 : 0.5) + Math.random() * 0.5;
      return items.slice().sort((a, b) => score(a) - score(b));
    }
    return shuffle(items);
  }
  function startQuiz() {
    const p = orderItems(pool({ forType: true }));
    if (!p.length) { toast("No questions match your setup"); return setup(); }
    quiz(S.cfg.count ? p.slice(0, S.cfg.count) : p, "Quiz");
  }

  function quiz(items, label) {
    if (!items.length) return home();
    const c = S.cfg, types = activeTypes(), testMode = c.feedback === "end";
    const st = { i: 0, score: 0, streak: 0, best: 0, xp: 0, wrong: [], log: [] };
    function show() {
      stopTimer(); window.scrollTo(0, 0);
      const it = items[st.i], fmt = formatFor(it, types);
      let left = c.timer;
      let body = "";
      let tfShown = null;
      if (fmt === "mc") {
        body = `<div class="answers">${shuffle([it.a, ...distractors(it, 3)]).map(v => `<button class="ans" data-val="${esc(v)}">${esc(v)}</button>`).join("")}</div>`;
      } else if (fmt === "tf") {
        tfShown = Math.random() < 0.5 ? it.a : pickOne(distractors(it, 3));
        body = `<div class="tfans">${esc(tfShown)}</div><div class="answers two"><button class="ans" data-val="true">✅ True</button><button class="ans" data-val="false">❌ False</button></div>`;
      } else {
        body = `<form id="fillf" class="fill"><input id="fillin" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Type your answer" enterkeyhint="done"><button class="btn" type="submit">Check</button></form>
          <div class="muted small">Tip: write 2.6×10⁻² as 2.6x10^-2. Units are optional.</div>`;
      }
      const fmtLabel = { mc: "", tf: "True or false?", fill: "Type the answer" }[fmt];
      $app.innerHTML = topBar(label, `<span class="pill">${st.i + 1}/${items.length}</span>`) + `
        <div class="hud"><span class="pill">${testMode ? "📝 Test mode" : "✅ " + st.score}</span><span class="pill streak">🔥 ${testMode ? "–" : st.streak}</span>${left ? `<span class="pill timer" id="tm">⏱ ${left}s</span>` : `<span class="pill">⭐ ${st.xp} XP</span>`}</div>
        <div class="progress"><i style="width:${100 * st.i / items.length}%"></i></div>
        <div class="qcard"><div class="tag">${esc(it.t || "General")}${curSet().custom ? "" : " · " + DNAME[it.d || 2]}${fmtLabel ? " · " + fmtLabel : ""}</div><div class="q">${esc(it.q)}</div></div>
        ${body}<div id="after"></div>`;
      let answered = false;
      if (fmt === "fill") {
        const inp = document.getElementById("fillin");
        setTimeout(() => inp.focus(), 50);
        document.getElementById("fillf").onsubmit = e => { e.preventDefault(); if (inp.value.trim()) finish(checkTyped(it, inp.value), inp.value); };
      } else {
        $app.querySelectorAll(".ans").forEach(b => b.onclick = () => {
          const v = b.dataset.val;
          const ok = fmt === "mc" ? v === it.a : (v === "true") === (tfShown === it.a);
          finish(ok, v, b);
        });
      }
      if (left) timerId = setInterval(() => {
        left--; const tm = document.getElementById("tm");
        if (tm) { tm.textContent = "⏱ " + left + "s"; tm.classList.toggle("low", left <= 5); }
        if (left <= 0) finish(false, null);
      }, 1000);

      function finish(ok, val, btn) {
        if (answered) return; answered = true; stopTimer();
        $app.querySelectorAll(".ans, #fillf button, #fillin").forEach(b => b.disabled = true);
        if (!testMode) {
          if (fmt === "mc") $app.querySelectorAll(".ans").forEach(b => b.classList.add(b.dataset.val === it.a ? "good" : b === btn ? "bad" : "dim"));
          if (fmt === "tf") $app.querySelectorAll(".ans").forEach(b => { const right = (b.dataset.val === "true") === (tfShown === it.a); b.classList.add(right ? "good" : b === btn ? "bad" : "dim"); });
          if (fmt === "fill") document.getElementById("fillin").classList.add(ok ? "good" : "bad");
        } else if (btn) btn.classList.add("sel");
        apply(ok);
        st.log.push({ it, ok, val, fmt, tfShown });
        const msg = val === null ? "⏱ Time's up! Answer: " + it.a : ok ? "✅ Correct!" : "❌ Not quite. Answer: " + it.a;
        const after = document.getElementById("after");
        after.innerHTML = testMode ? "" :
          `<div class="explain"><b>${esc(msg)}</b>${it.x ? "<br>" + esc(it.x) : ""}</div>` +
          (it.n ? `<div class="explain note">📝 ${esc(it.n)}</div>` : "") +
          (fmt === "fill" && !ok && val ? `<button class="btn ghost" id="override">I had it right, count it</button>` : "");
        after.insertAdjacentHTML("beforeend", `<button class="btn" id="next">${st.i + 1 < items.length ? "Next" : "See results"}</button>`);
        const ov = document.getElementById("override");
        if (ov) ov.onclick = () => { st.wrong.pop(); st.log[st.log.length - 1].ok = true; apply(true, true); ov.remove(); document.getElementById("fillin").classList.replace("bad", "good"); toast("Counted ✅"); };
        document.getElementById("next").onclick = () => { st.i++; st.i < items.length ? show() : done(); };
        if (testMode) { setTimeout(() => { if (document.getElementById("next")) document.getElementById("next").click(); }, 350); }
        else document.getElementById("next").scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      function apply(ok, fix) {
        record(it, ok);
        if (ok) {
          st.score++; st.streak = fix ? st.streak : st.streak + 1; st.best = Math.max(st.best, st.streak);
          const gain = (fmt === "fill" ? 15 : fmt === "tf" ? 6 : 10) + Math.min(st.streak - 1, 5) * 2 + ((it.d || 2) - 2) * 3;
          st.xp += Math.max(gain, 3); addXp(Math.max(gain, 3));
          if (!testMode && !fix && st.streak % 5 === 0) toast("🔥 " + st.streak + " in a row!");
          vibrate(15);
        } else { st.streak = 0; st.wrong.push(it); vibrate([30, 40, 30]); }
      }
    }
    function done() {
      stopTimer(); window.scrollTo(0, 0);
      const d = setData(), pct = Math.round(100 * st.score / items.length);
      d.played++; if (label === "Quiz" && items.length >= 10) d.bestQuiz = Math.max(d.bestQuiz, pct); save();
      const em = pct === 100 ? "🏆" : pct >= 80 ? "🎉" : pct >= 60 ? "👍" : "📚";
      const fmtYour = l => l.val === null ? "No answer" : l.fmt === "tf" ? (l.val === "true" ? "True" : "False") + " for “" + l.tfShown + "”" : l.val;
      $app.innerHTML = topBar(label + " results") + `
        <div class="result"><div class="emoji">${em}</div><div class="score">${st.score}/${items.length}</div>
        <div class="muted">${pct}%${testMode ? "" : " · best streak " + st.best} · +${st.xp} XP</div></div>
        ${testMode ? `<h2>Every question</h2><div class="list">${st.log.map(l => `<div class="li ${l.ok ? "okli" : "badli"}">${l.ok ? "✅" : "❌"} ${esc(l.it.q)}<div class="a">${esc(l.it.a)}</div>${l.ok ? "" : `<div class="you">You: ${esc(fmtYour(l))}</div>`}${l.it.x && !l.ok ? `<div class="muted small" style="margin-top:4px">${esc(l.it.x)}</div>` : ""}</div>`).join("")}</div>`
        : st.wrong.length ? `<h2>Fix these</h2><div class="list">${st.wrong.map(w => `<div class="li">${esc(w.q)}<div class="a">${esc(w.a)}</div></div>`).join("")}</div>` : ""}
        <button class="btn" id="again">Play again</button>
        ${st.wrong.length ? `<button class="btn ghost" id="redo">Retry the ${st.wrong.length} I missed</button>` : ""}
        <button class="btn ghost" data-go="setup">Change setup</button>
        <button class="btn ghost" data-go="home">Home</button>`;
      document.getElementById("again").onclick = () => label === "Quiz" ? startQuiz() : label === "Review Missed" ? review() : quiz(shuffle(items), label);
      const r = document.getElementById("redo"); if (r) r.onclick = () => quiz(shuffle(st.wrong), "Retry");
    }
    show();
  }

  function review() {
    const d = setData();
    const items = Object.keys(d.missed).map(byId).filter(Boolean);
    if (!items.length) { toast("Nothing to review 🎉"); return home(); }
    quiz(shuffle(items), "Review Missed");
  }

  // ---------- speed round ----------
  function speed() {
    const items = shuffle(pool());
    if (!items.length) return home();
    const types = activeTypes().filter(t => t !== "fill");
    let i = 0, score = 0, left = 60, combo = 0, wrongs = 0;
    $app.innerHTML = topBar("Speed Round") + `
      <div class="result"><div class="emoji">⚡</div><div class="score">60s</div>
      <div class="muted">Answer as many as you can. Every 3 in a row adds 3 bonus seconds. Each miss costs 2 seconds. Uses your topics, difficulty and ${types.includes("tf") && types.includes("mc") ? "multiple choice + true/false" : types.includes("tf") ? "true/false" : "multiple choice"}.</div></div>
      <button class="btn" id="go">Start</button>`;
    document.getElementById("go").onclick = () => {
      timerId = setInterval(() => { left--; paintHud(); if (left <= 0) end(); }, 1000);
      show();
    };
    function paintHud() {
      const tm = document.getElementById("tm"); if (!tm) return;
      tm.textContent = "⏱ " + Math.max(0, left) + "s"; tm.classList.toggle("low", left <= 10);
      const sc = document.getElementById("sc"); if (sc) sc.textContent = "✅ " + score;
    }
    function show() {
      const it = items[i % items.length];
      const fmt = types.length ? formatFor(it, types) : "mc";
      const tfShown = fmt === "tf" ? (Math.random() < 0.5 ? it.a : pickOne(distractors(it, 3))) : null;
      const btns = fmt === "tf" ? `<div class="tfans">${esc(tfShown)}</div><div class="answers two"><button class="ans" data-val="true">✅ True</button><button class="ans" data-val="false">❌ False</button></div>`
        : `<div class="answers">${shuffle([it.a, ...distractors(it, 3)]).map(v => `<button class="ans" data-val="${esc(v)}">${esc(v)}</button>`).join("")}</div>`;
      $app.innerHTML = topBar("Speed Round") + `
        <div class="hud"><span class="pill" id="sc">✅ ${score}</span><span class="pill streak">🔥 ${combo}</span><span class="pill timer" id="tm">⏱ ${left}s</span></div>
        <div class="qcard"><div class="tag">${esc(it.t || "General")}${fmt === "tf" ? " · True or false?" : ""}</div><div class="q">${esc(it.q)}</div></div>${btns}`;
      paintHud();
      const rightOf = b => fmt === "tf" ? (b.dataset.val === "true") === (tfShown === it.a) : b.dataset.val === it.a;
      $app.querySelectorAll(".ans").forEach(b => b.onclick = () => {
        const ok = rightOf(b);
        record(it, ok);
        b.classList.add(ok ? "good" : "bad");
        if (ok) { score++; combo++; addXp(5); vibrate(10); if (combo % 3 === 0) { left += 3; toast("+3s ⚡"); } }
        else { combo = 0; wrongs++; left -= 2; vibrate([30, 40, 30]); $app.querySelectorAll(".ans").forEach(x => { if (rightOf(x)) x.classList.add("good"); }); }
        $app.querySelectorAll(".ans").forEach(x => x.disabled = true);
        i++;
        setTimeout(() => { if (left > 0) show(); else end(); }, ok ? 250 : 900);
      });
    }
    function end() {
      if (!timerId) return; stopTimer();
      const d = setData(), best = score > d.bestSpeed; d.played++;
      if (best) d.bestSpeed = score; save();
      $app.innerHTML = topBar("Speed Round") + `
        <div class="result"><div class="emoji">${best ? "🏆" : "⚡"}</div><div class="score">${score}</div>
        <div class="muted">${best ? "New best!" : "Best: " + d.bestSpeed} · ${wrongs} missed</div></div>
        <button class="btn" data-go="speed">Play again</button><button class="btn ghost" data-go="home">Home</button>`;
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
        setData().played++; save();
        $app.innerHTML = topBar("Flashcards") + `
          <div class="result"><div class="emoji">🃏</div><div class="score">Done!</div>
          <div class="muted">You went through all ${total} cards.</div></div>
          <button class="btn" data-go="cards">Shuffle and go again</button><button class="btn ghost" data-go="home">Home</button>`;
        return;
      }
      const it = deck[0];
      $app.innerHTML = topBar("Flashcards", `<span class="pill">${got}/${total}</span>`) + `
        <div class="progress"><i style="width:${100 * got / total}%"></i></div>
        <div class="flip" id="flip"><div class="inner">
          <div class="face front"><div class="tag muted small">${esc(it.t || "General")}</div><div class="big">${esc(it.q)}</div><div class="hint">Tap to flip</div></div>
          <div class="face back"><div class="big">${esc(it.a)}</div>${it.x ? `<div class="ex">${esc(it.x)}</div>` : ""}<div class="hint">Tap to flip back</div></div>
        </div></div>
        <div class="btnrow"><button class="btn again" id="again">↻ Again</button><button class="btn got" id="got">✓ Got it</button></div>`;
      const f = document.getElementById("flip");
      f.onclick = () => f.classList.toggle("on");
      document.getElementById("got").onclick = () => { record(it, true); addXp(3); deck.shift(); got++; show(); };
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
    if (picked.length < 3) { toast("Not enough short questions in your setup for Match"); return home(); }
    const tiles = shuffle([...picked.map(p => ({ k: p.id, side: "q", txt: p.q })), ...picked.map(p => ({ k: p.id, side: "a", txt: p.a }))]);
    let sel = null, left = picked.length, misses = 0;
    const t0 = performance.now();
    $app.innerHTML = topBar("Match", `<span class="pill" id="mt">0.0s</span>`) + `
      <div class="muted small" style="margin-bottom:10px">Tap a question, then its answer. Answers are the lighter tiles.</div>
      <div class="grid">${tiles.map((t, n) => `<button class="tile ${t.side}" data-n="${n}">${esc(t.txt)}</button>`).join("")}</div>`;
    timerId = setInterval(() => { const m = document.getElementById("mt"); if (m) m.textContent = ((performance.now() - t0) / 1000).toFixed(1) + "s"; }, 100);
    $app.querySelectorAll(".tile").forEach(el => el.onclick = () => {
      const t = tiles[+el.dataset.n];
      if (!sel) { sel = el; el.classList.add("sel"); return; }
      if (sel === el) { el.classList.remove("sel"); sel = null; return; }
      const s = tiles[+sel.dataset.n];
      if (s.k === t.k && s.side !== t.side) {
        sel.classList.add("ok"); el.classList.add("ok"); record(byId(t.k), true); addXp(4); vibrate(12);
        sel = null; left--;
        if (!left) finish();
      } else {
        misses++; vibrate([30, 40, 30]);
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
        $app.innerHTML = topBar("Match") + `
          <div class="result"><div class="emoji">${best ? "🏆" : "🧩"}</div><div class="score">${secs.toFixed(1)}s</div>
          <div class="muted">${misses ? misses + " wrong pair" + (misses === 1 ? "" : "s") + " (+1s each) · " : ""}${best ? "New best!" : "Best: " + d.bestMatch.toFixed(1) + "s"}</div></div>
          <h2>The pairs</h2><div class="list">${picked.map(p => `<div class="li">${esc(p.q)}<div class="a">${esc(p.a)}</div></div>`).join("")}</div>
          <button class="btn" data-go="match">Play again</button><button class="btn ghost" data-go="home">Home</button>`;
      }, 350);
    }
  }

  // ---------- my questions ----------
  function editor(editId) {
    stopTimer();
    const mine = S.custom, ed = editId ? mine.find(i => i.id === editId) : null;
    const topicsList = [...new Set(mine.map(i => i.t).filter(Boolean))];
    $app.innerHTML = topBar("My Questions", `<span class="pill">${mine.length}</span>`) + `
      <div class="muted small">Your questions save on this device and work in every game mode. Wrong answers are optional; if you skip them, the game borrows answers from your other questions.</div>
      <form id="qform" class="qform">
        <label>Topic<input id="f_t" list="topiclist" maxlength="40" placeholder="e.g. Unit 5" value="${esc(ed ? ed.t : (S.lastTopic || ""))}"></label>
        <datalist id="topiclist">${topicsList.map(t => `<option value="${esc(t)}">`).join("")}</datalist>
        <label>Question<textarea id="f_q" rows="2" maxlength="300" required placeholder="What is the charge of a proton?">${esc(ed ? ed.q : "")}</textarea></label>
        <label>Answer<input id="f_a" maxlength="120" required placeholder="Positive (+1)" value="${esc(ed ? ed.a : "")}"></label>
        <label>Wrong answers (optional, one per line)<textarea id="f_w" rows="3" maxlength="400" placeholder="Negative\nNeutral\nIt depends">${esc(ed ? (ed.w || []).join("\n") : "")}</textarea></label>
        <label>Explanation (optional)<input id="f_x" maxlength="300" value="${esc(ed ? ed.x || "" : "")}"></label>
        <button class="btn" type="submit">${ed ? "Save changes" : "Add question"}</button>
        ${ed ? `<button class="btn ghost" type="button" id="cancel">Cancel edit</button>` : ""}
      </form>
      <details class="bulk"><summary>Paste a bunch at once</summary>
        <div class="muted small" style="margin:8px 0">One per line: <b>question | answer</b>, and wrong answers after more | marks if you want. They go in the topic above.</div>
        <textarea id="bulk" rows="6" placeholder="Symbol for sodium | Na | So | S | Sd\nProtons in carbon | 6"></textarea>
        <button class="btn ghost" id="bulkadd" type="button">Add these</button>
      </details>
      ${mine.length ? `<h2>Your questions</h2><div class="list">${mine.map(i => `<div class="li"><div class="muted small">${esc(i.t || "General")}</div>${esc(i.q)}<div class="a">${esc(i.a)}</div>
        <div class="lirow"><button class="mini" data-edit="${i.id}">Edit</button><button class="mini danger" data-del="${i.id}">Delete</button></div></div>`).join("")}</div>
        <button class="btn" id="playmine">Play My Questions</button>` : ""}`;
    const newId = () => "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    document.getElementById("qform").onsubmit = e => {
      e.preventDefault();
      const v = id => document.getElementById(id).value.trim();
      const q = v("f_q"), a = v("f_a");
      if (!q || !a) return toast("Add a question and an answer");
      const w = v("f_w").split("\n").map(s => s.trim()).filter(s => s && s !== a).slice(0, 5);
      const item = { id: ed ? ed.id : newId(), t: v("f_t") || "General", q, a, w, x: v("f_x") || undefined };
      S.lastTopic = item.t;
      if (ed) mine[mine.indexOf(ed)] = item; else mine.push(item);
      save(); toast(ed ? "Saved ✅" : "Added ✅"); editor();
    };
    const c = document.getElementById("cancel"); if (c) c.onclick = () => editor();
    document.getElementById("bulkadd").onclick = () => {
      const t = document.getElementById("f_t").value.trim() || "General"; let n = 0;
      document.getElementById("bulk").value.split("\n").forEach(line => {
        const parts = line.split("|").map(s => s.trim()).filter(Boolean);
        if (parts.length >= 2) { mine.push({ id: newId(), t, q: parts[0].slice(0, 300), a: parts[1].slice(0, 120), w: parts.slice(2, 7) }); n++; }
      });
      if (!n) return toast("Use question | answer on each line");
      S.lastTopic = t; save(); toast("Added " + n + " ✅"); editor();
    };
    $app.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => editor(b.dataset.edit));
    $app.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
      if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Tap to confirm"; return; }
      S.custom = S.custom.filter(i => i.id !== b.dataset.del); save(); editor();
    });
    const pm = document.getElementById("playmine"); if (pm) pm.onclick = () => { S.set = MINE.id; save(); home(); };
  }

  // ---------- routing ----------
  const routes = { home, setup, quiz: startQuiz, speed, cards, match, review, editor: () => editor() };
  $app.addEventListener("click", e => {
    const g = e.target.closest("[data-go]");
    if (g && !g.classList.contains("disabled")) { stopTimer(); window.scrollTo(0, 0); routes[g.dataset.go](); }
  });
  home();
})();
