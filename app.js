/* Study Games — quiz, speed round, flashcards, match, and missed-question review.
   Question sets live in sets/*.js and register themselves on window.STUDY_SETS. */
(function () {
  "use strict";
  const SETS = window.STUDY_SETS || [];
  const KEY = "studygames:v1";
  const $app = document.getElementById("app");

  // ---------- storage ----------
  const blank = () => ({ xp: 0, set: SETS[0] && SETS[0].id, topic: "All", sets: {} });
  let S;
  try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { S = blank(); }
  if (!SETS.find(s => s.id === S.set)) S.set = SETS[0] && SETS[0].id;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const setData = () => {
    S.sets[S.set] = S.sets[S.set] || { seen: {}, right: {}, missed: {}, bestQuiz: 0, bestSpeed: 0, bestMatch: 0, played: 0 };
    return S.sets[S.set];
  };

  // ---------- helpers ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const curSet = () => SETS.find(s => s.id === S.set) || SETS[0];
  const topics = () => ["All", ...new Set(curSet().items.map(i => i.t))];
  const pool = () => { const it = curSet().items; return S.topic === "All" ? it : it.filter(i => i.t === S.topic); };
  const byId = id => curSet().items.find(i => i.id === id);
  const level = xp => Math.floor(Math.sqrt(xp / 50)) + 1;
  const lvlFloor = l => 50 * (l - 1) * (l - 1);
  let timerId = null;
  const stopTimer = () => { if (timerId) { clearInterval(timerId); timerId = null; } };
  const vibrate = ms => { if (navigator.vibrate) navigator.vibrate(ms); };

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
  const choicesFor = item => shuffle([item.a, ...item.w]);
  const topBar = (title, right) =>
    `<div class="top"><button class="back" data-go="home" aria-label="Back">‹</button><div class="title">${esc(title)}</div>${right || ""}</div>`;

  // ---------- home ----------
  function home() {
    stopTimer();
    const set = curSet(), d = setData(), lv = level(S.xp);
    const pct = Math.min(100, Math.round(100 * (S.xp - lvlFloor(lv)) / (lvlFloor(lv + 1) - lvlFloor(lv))));
    const missedN = Object.keys(d.missed).filter(byId).length;
    const n = pool().length;
    $app.innerHTML = `
      <div class="hero">
        <div><h1>Study Games</h1><div class="muted">${set.emoji || "📚"} ${esc(set.title)} · ${set.items.length} questions</div></div>
        <div class="lvl"><b>Lv ${lv}</b><span>${S.xp} XP</span></div>
      </div>
      <div class="xpbar"><i style="width:${pct}%"></i></div>
      ${SETS.length > 1 ? `<select class="setpick" id="setpick">${SETS.map(s => `<option value="${s.id}" ${s.id === S.set ? "selected" : ""}>${s.emoji || "📚"} ${esc(s.title)} (${s.items.length})</option>`).join("")}</select>` : ""}
      <h2>Topic</h2>
      <div class="chips">${topics().map(t => `<button class="chip ${t === S.topic ? "on" : ""}" data-topic="${esc(t)}">${esc(t)}</button>`).join("")}</div>
      <div class="muted small" style="margin:2px 0 4px">${n} question${n === 1 ? "" : "s"} in this topic</div>
      <h2>Play</h2>
      <div class="modes">
        <button class="mode" data-go="quizSetup"><span class="ic">🎯</span><b>Quiz</b><small>Multiple choice with streaks and explanations</small></button>
        <button class="mode" data-go="speed"><span class="ic">⚡</span><b>Speed Round</b><small>60 seconds. Answer as many as you can</small></button>
        <button class="mode" data-go="cards"><span class="ic">🃏</span><b>Flashcards</b><small>Flip, then sort into got it / again</small></button>
        <button class="mode" data-go="match"><span class="ic">🧩</span><b>Match</b><small>Pair 6 questions with answers, fast</small></button>
        <button class="mode wide ${missedN ? "" : "disabled"}" data-go="review"><span class="ic">🔁</span><div><b>Review Missed</b><br><small>${missedN ? missedN + " question" + (missedN === 1 ? "" : "s") + " to fix" : "Nothing missed yet. Nice."}</small></div></button>
      </div>
      <h2>Your progress</h2>
      <div class="stats">
        <div class="stat"><b>${mastery()}%</b><span>Mastered</span></div>
        <div class="stat"><b>${d.bestQuiz}%</b><span>Best quiz</span></div>
        <div class="stat"><b>${d.bestSpeed}</b><span>Best speed</span></div>
      </div>
      <div class="stats" style="margin-top:10px;grid-template-columns:1fr 1fr">
        <div class="stat"><b>${d.bestMatch ? d.bestMatch.toFixed(1) + "s" : "—"}</b><span>Fastest match</span></div>
        <div class="stat"><b>${d.played}</b><span>Games played</span></div>
      </div>
      <div class="foot"><button class="linkbtn" id="reset">Reset progress for this set</button></div>`;
    const sp = document.getElementById("setpick");
    if (sp) sp.onchange = () => { S.set = sp.value; S.topic = "All"; save(); home(); };
    $app.querySelectorAll("[data-topic]").forEach(b => b.onclick = () => { S.topic = b.dataset.topic; save(); home(); });
    const rb = document.getElementById("reset");
    rb.onclick = () => {
      if (rb.dataset.armed) { delete S.sets[S.set]; save(); toast("Progress reset"); home(); return; }
      rb.dataset.armed = "1"; rb.textContent = "Tap again to reset " + set.title;
      setTimeout(() => { if (rb.isConnected) { delete rb.dataset.armed; rb.textContent = "Reset progress for this set"; } }, 4000);
    };
  }

  // ---------- quiz (also used for review) ----------
  function quizSetup() {
    const n = pool().length;
    const opts = [10, 20, n].filter((v, i, a) => v <= n && a.indexOf(v) === i);
    $app.innerHTML = topBar("Quiz") + `
      <div class="qcard"><div class="tag">${esc(S.topic)}</div><div class="q">How many questions?</div></div>
      <div class="answers">${opts.map(v => `<button class="ans" data-n="${v}">${v === n ? "All " + n : v + " questions"}</button>`).join("")}</div>
      <div class="seg" style="margin-top:18px"><button id="t0" class="${S.timed ? "" : "on"}">Untimed</button><button id="t1" class="${S.timed ? "on" : ""}">20s per question</button></div>`;
    document.getElementById("t0").onclick = () => { S.timed = false; save(); quizSetup(); };
    document.getElementById("t1").onclick = () => { S.timed = true; save(); quizSetup(); };
    $app.querySelectorAll("[data-n]").forEach(b => b.onclick = () => quiz(shuffle(pool()).slice(0, +b.dataset.n), "Quiz"));
  }

  function quiz(items, label) {
    if (!items.length) return home();
    const st = { i: 0, score: 0, streak: 0, best: 0, xp: 0, wrong: [] };
    const timed = label === "Quiz" && S.timed;
    function show() {
      stopTimer();
      const it = items[st.i], ch = choicesFor(it);
      let left = 20;
      $app.innerHTML = topBar(label, `<span class="pill">${st.i + 1}/${items.length}</span>`) + `
        <div class="hud"><span class="pill">✅ ${st.score}</span><span class="pill streak">🔥 ${st.streak}</span>${timed ? `<span class="pill timer" id="tm">⏱ ${left}s</span>` : `<span class="pill">⭐ ${st.xp} XP</span>`}</div>
        <div class="progress"><i style="width:${100 * st.i / items.length}%"></i></div>
        <div class="qcard"><div class="tag">${esc(it.t)}</div><div class="q">${esc(it.q)}</div></div>
        <div class="answers">${ch.map(c => `<button class="ans">${esc(c)}</button>`).join("")}</div>
        <div id="after"></div>`;
      const btns = [...$app.querySelectorAll(".ans")];
      btns.forEach(b => b.onclick = () => pick(b.textContent));
      if (timed) {
        timerId = setInterval(() => {
          left--; const tm = document.getElementById("tm");
          if (tm) { tm.textContent = "⏱ " + left + "s"; tm.classList.toggle("low", left <= 5); }
          if (left <= 0) pick(null);
        }, 1000);
      }
      function pick(val) {
        stopTimer();
        const ok = val === it.a;
        btns.forEach(b => {
          b.disabled = true;
          if (b.textContent === it.a) b.classList.add("good");
          else if (b.textContent === val) b.classList.add("bad");
          else b.classList.add("dim");
        });
        record(it, ok);
        if (ok) {
          st.score++; st.streak++; st.best = Math.max(st.best, st.streak);
          const gain = 10 + Math.min(st.streak - 1, 5) * 2; st.xp += gain; addXp(gain);
          if (st.streak > 0 && st.streak % 5 === 0) toast("🔥 " + st.streak + " in a row!");
          vibrate(15);
        } else { st.streak = 0; st.wrong.push(it); vibrate([30, 40, 30]); }
        const msg = (val === null ? "⏱ Time's up! " : ok ? "✅ Correct! " : "❌ Not quite. ") + (ok ? "" : "Answer: " + it.a);
        document.getElementById("after").innerHTML =
          `<div class="explain"><b>${esc(msg)}</b>${it.x ? "<br>" + esc(it.x) : ""}</div>` +
          (it.n ? `<div class="explain note">📝 ${esc(it.n)}</div>` : "") +
          `<button class="btn" id="next">${st.i + 1 < items.length ? "Next" : "See results"}</button>`;
        document.getElementById("next").onclick = () => { st.i++; st.i < items.length ? show() : done(); };
        document.getElementById("next").scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
    function done() {
      stopTimer();
      const d = setData(), pct = Math.round(100 * st.score / items.length);
      d.played++; if (label === "Quiz" && items.length >= 10) d.bestQuiz = Math.max(d.bestQuiz, pct); save();
      const em = pct === 100 ? "🏆" : pct >= 80 ? "🎉" : pct >= 60 ? "👍" : "📚";
      $app.innerHTML = topBar(label + " results") + `
        <div class="result"><div class="emoji">${em}</div><div class="score">${st.score}/${items.length}</div>
        <div class="muted">${pct}% · best streak ${st.best} · +${st.xp} XP</div></div>
        ${st.wrong.length ? `<h2>Fix these</h2><div class="list">${st.wrong.map(w => `<div class="li">${esc(w.q)}<div class="a">${esc(w.a)}</div></div>`).join("")}</div>` : ""}
        <button class="btn" id="again">Play again</button>
        ${st.wrong.length ? `<button class="btn ghost" id="redo">Retry the ${st.wrong.length} I missed</button>` : ""}
        <button class="btn ghost" data-go="home">Home</button>`;
      document.getElementById("again").onclick = () => label === "Quiz" ? quiz(shuffle(pool()).slice(0, items.length), "Quiz") : review();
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
    let i = 0, score = 0, left = 60, combo = 0, wrongs = 0;
    $app.innerHTML = topBar("Speed Round") + `
      <div class="result"><div class="emoji">⚡</div><div class="score">60s</div>
      <div class="muted">Answer as many as you can. Every 3 in a row adds 3 bonus seconds. Each miss costs 2 seconds.</div></div>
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
      $app.innerHTML = topBar("Speed Round") + `
        <div class="hud"><span class="pill" id="sc">✅ ${score}</span><span class="pill streak">🔥 ${combo}</span><span class="pill timer" id="tm">⏱ ${left}s</span></div>
        <div class="qcard"><div class="tag">${esc(it.t)}</div><div class="q">${esc(it.q)}</div></div>
        <div class="answers">${choicesFor(it).map(c => `<button class="ans">${esc(c)}</button>`).join("")}</div>`;
      paintHud();
      [...$app.querySelectorAll(".ans")].forEach(b => b.onclick = () => {
        const ok = b.textContent === it.a;
        record(it, ok);
        b.classList.add(ok ? "good" : "bad");
        if (ok) { score++; combo++; addXp(5); vibrate(10); if (combo % 3 === 0) { left += 3; toast("+3s ⚡"); } }
        else { combo = 0; wrongs++; left -= 2; vibrate([30, 40, 30]); $app.querySelectorAll(".ans").forEach(x => { if (x.textContent === it.a) x.classList.add("good"); }); }
        $app.querySelectorAll(".ans").forEach(x => x.disabled = true);
        i++;
        setTimeout(() => { if (left > 0) show(); else end(); }, ok ? 250 : 700);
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
    let deck = shuffle(pool()), got = 0;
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
          <div class="face front"><div class="tag muted small">${esc(it.t)}</div><div class="big">${esc(it.q)}</div><div class="hint">Tap to flip</div></div>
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
    if (picked.length < 3) { toast("Not enough short questions in this topic for Match"); return home(); }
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

  // ---------- routing ----------
  const routes = { home, quizSetup, speed, cards, match, review };
  $app.addEventListener("click", e => {
    const g = e.target.closest("[data-go]");
    if (g && !g.classList.contains("disabled")) { stopTimer(); window.scrollTo(0, 0); routes[g.dataset.go](); }
  });
  if (!SETS.length) { $app.innerHTML = "<h1>No study sets found</h1>"; return; }
  home();
})();
