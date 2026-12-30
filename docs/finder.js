/* 같은 이름을 쓰는 곳을 지도에 모두 켜 두고, 단서가 나올 때마다 맞지 않는 곳의 불을 끈다. */
((root) => {
  const $ = (s) => document.querySelector(s);
  const C = root.Check, K = Math.cos(36.2 * Math.PI / 180), FULL = [125.7, 33.0, 131.1, 38.7];
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, still ? 0 : ms));
  const josa = (s, a, b) => { const c = s.charCodeAt(s.length - 1) - 0xac00; return c >= 0 && c < 11172 ? s + (c % 28 ? a : b) : `${s}${b}`; };
  let map = null, cv, g, name = "", list = [], left = [], near = null, far = false, view = FULL, glow = [], raf = 0, turn = 0;

  const base = () => (map = map || C.get("r/map.json").catch((e) => { map = null; throw e; }));
  let dots = [], fine = null; // fine은 다가갔을 때 쓰는 촘촘한 점(소수 셋째 자리)
  const seek = () => $(innerWidth < 900 ? ".mapbox" : "#head").scrollIntoView({ block: innerWidth < 900 ? "start" : "nearest" });
  const zoom = () => { if (fine === null) { fine = 0; fetch(`${C.base}r/dots.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((b) => { fine = new Uint16Array(b); paint(); }).catch(() => (fine = null)); } };

  /* 지도: 바탕의 작은 점도 전국 의료기관의 실제 위치다 */
  function place(v) {
    const w = cv.clientWidth, h = cv.clientHeight, s = Math.min(w / ((v[2] - v[0]) * K), h / (v[3] - v[1]));
    const ox = (w - (v[2] - v[0]) * K * s) / 2, oy = (h - (v[3] - v[1]) * s) / 2;
    return (x, y) => [ox + (x - v[0]) * K * s, oy + (v[3] - y) * s, s];
  }
  function paint() {
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const at = place(view), s = at(0, 0)[2], r = Math.max(0.8, Math.min(3.2, s * 0.0045));
    const near2 = view[2] - view[0] < 3.2 && fine && fine.length, D = near2 ? fine : dots;
    g.fillStyle = near2 ? "rgba(22,27,34,.34)" : "rgba(22,27,34,.24)";
    const q = near2 ? 1000 : 100, x0 = near2 ? 124 : 0, y0 = near2 ? 33 : 0, e = near2 ? 0.75 : r;
    for (let i = 0; i < D.length; i += 2) {
      const [x, y] = at(x0 + D[i] / q, y0 + D[i + 1] / q);
      if (x > -4 && y > -4 && x < w + 4 && y < h + 4) g.fillRect(x - e, y - e, e * 2, e * 2);
    }
    const big = left.length === 1 ? 9 : left.length < 8 ? 7 : 5;
    list.forEach((q, i) => {
      if (!q[10] || !q[10].length) return;
      const [x, y] = at(...q[10]), on = glow[i];
      if (on < 0.99) { g.strokeStyle = `rgba(22,27,34,${0.5 * (1 - on)})`; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.stroke(); }
      if (on > 0.01) {
        g.fillStyle = `rgba(200,50,26,${0.16 * on})`; g.beginPath(); g.arc(x, y, big * 2.3, 0, 7); g.fill();
        g.fillStyle = `rgba(200,50,26,${on})`; g.beginPath(); g.arc(x, y, big * (0.5 + on / 2), 0, 7); g.fill();
      }
    });
    const o = left.length === 1 && list[left[0]]; // 한 곳만 남으면 시군구 이름을 적는다
    if (o && o[10] && o[10].length && glow[left[0]] > 0.9) {
      const [x, y] = at(...o[10]), t = o[3].split(" ").slice(1).filter((v) => /[시군구]$/.test(v)).slice(0, 2).join(" ").replace(/^(?=\S+구$)/, `${root.Clue.region(o).sido} `);
      g.font = '700 17px "IBM Plex Sans KR",sans-serif'; g.textAlign = x > w * 0.6 ? "right" : "left";
      g.lineWidth = 5; g.strokeStyle = "#e8ede8"; g.fillStyle = "#c8321a";
      const tx = x + (x > w * 0.6 ? -26 : 26); g.strokeText(t, tx, y + 6); g.fillText(t, tx, y + 6);
    }
  }
  // 남은 곳이 화면에 차도록 다가간다. 바탕 점의 간격이 드러나지 않을 만큼만 다가간다
  function frame() {
    const p = left.map((i) => list[i][10]).filter((q) => q && q.length);
    if (far || !p.length || left.length === list.length) return FULL;
    const x = p.map((q) => q[0]), y = p.map((q) => q[1]);
    const mx = (Math.min(...x) + Math.max(...x)) / 2, my = (Math.min(...y) + Math.max(...y)) / 2;
    const s = Math.max(0.9, (Math.max(...x) - Math.min(...x)) * 1.5, (Math.max(...y) - Math.min(...y)) * 1.5);
    return s > 4 ? FULL : [mx - s / 2, my - s / 2, mx + s / 2, my + s / 2];
  }
  function move(ms = 800) {
    cancelAnimationFrame(raf);
    const a = view.slice(), b = frame(), g0 = glow.slice(), on = new Set(left), t0 = performance.now();
    const n0 = +$("#num").textContent.replace(/\D/g, "") || 0;
    if (still) ms = 0;
    const tick = (t) => {
      const k = ms ? Math.min(1, Math.max(0, (t - t0) / ms)) : 1, z = 1 - (1 - k) ** 3;
      view = a.map((v, i) => v + (b[i] - v) * z);
      glow = list.map((_, i) => (g0[i] ?? 0) + ((on.has(i) ? 1 : 0) - (g0[i] ?? 0)) * z);
      $("#num").textContent = Math.round(n0 + (left.length - n0) * z);
      paint();
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    cv.setAttribute("aria-label", `${name} ${left.length}곳의 위치를 표시한 지도`);
  }

  /* 남은 곳 목록: 많으면 시도, 그다음 시군구, 적으면 주소를 보여 준다 */
  const km = (q) => { const [x, y] = q[10] || []; if (!near || !x) return 1e9; return Math.hypot((x - near[0]) * 111.3 * K, (y - near[1]) * 111.3); };
  function rest() {
    const box = $("#rest");
    if (left.length === 1) { box.innerHTML = ""; return; }
    const by = {}, small = left.length <= 8 || near;
    if (!small) {
      const S = (i) => root.Clue.region(list[i]).sido, one = new Set(left.map(S)).size === 1;
      left.forEach((i) => { const k = one ? list[i][3].split(" ")[1] : S(i); (by[k] = by[k] || []).push(i); });
      box.innerHTML = `<p class="fine">지역을 알고 있다면 바로 고르세요.</p><div class="regions">${Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `<button type="button" data-l="${v.join()}">${C.esc(k)} <b>${v.length}</b></button>`).join("")}</div>`;
    } else {
      const l = left.slice().sort((a, b) => km(list[a]) - km(list[b])).slice(0, near ? 6 : 8);
      box.innerHTML = `<p class="fine">${near ? "지금 있는 곳에서 가까운 순서입니다. 직선거리로 쟀습니다." : "남은 곳입니다. 맞는 주소를 고르세요."}</p><ul class="pick">${l.map((i) => `<li><button type="button" data-l="${i}">${C.esc(list[i][3])}${near && km(list[i]) < 1e8 ? ` <b>${km(list[i]).toFixed(1)}km</b>` : ""}</button></li>`).join("")}</ul>`;
    }
    box.querySelectorAll("[data-l]").forEach((b) => (b.onclick = () => { turn++; $("#trace").hidden = true; seek(); left = b.dataset.l.split(",").map(Number); near = null; move(); done("", left.length === 1 ? "picked" : ""); }));
  }
  function done(msg, end) {
    $("#told").innerHTML = msg; $("#told").hidden = !msg;
    const one = left.length === 1;
    $("#place").innerHTML = "";
    if (one) C.show($("#place"), name, list[left[0]]);
    $("#place").hidden = !one;
    $("#undo").hidden = left.length === list.length;
    $("#askback").hidden = one && end !== "wrong" && end !== "one";
    const n = C.esc(name), city = one ? root.Clue.region(list[left[0]]) : null, at = city && C.esc([city.si || city.sido, city.gu].filter(Boolean).join(" "));
    // 가장 큰 글자는 언제나 지금 알게 된 것을 말한다
    if (list.length > 1) $("#head").innerHTML = end === "exact" ? `AI가 말한 ${josa(n, "은", "는")} <em>${at}</em>에 있습니다`
      : end === "wrong" ? `AI가 말한 주소에는 ${josa(n, "이", "가")} <em>없습니다</em>` : end === "away" ? `AI가 말한 지역에는 ${josa(n, "이", "가")} <em>없습니다</em>`
      : one ? `<em>${at}</em>에 있는 ${n}입니다` : left.length < list.length ? `${n} <em>${left.length}곳</em>이 남았습니다`
      : `전국에 <em>${list.length}곳</em>이 ${josa(n, "이라는", "라는")} 이름을 씁니다`;
    $("#head").hidden = $("#here").hidden = end === "traced";
    rest();
  }
  const reset = () => { turn++; far = false; $("#trace").hidden = true; left = list.map((_, i) => i); near = null; $("#second").value = ""; $("#clues").innerHTML = ""; move(600); done(""); };

  /* 두 번째 대답을 읽어 한 단계씩 좁힌다 */
  async function second(text, quiet) {
    const my = ++turn, c = root.Clue.read(text, [name, ...new Set(list.map((q) => q[1]))].slice(list.length ? 1 : 0), (await base()).gu), r = root.Clue.narrow(list, c);
    if (my !== turn) return;
    far = false; if (!quiet) $("#trace").hidden = true;
    left = list.map((_, i) => i); near = null; $("#clues").innerHTML = ""; $("#told").hidden = $("#place").hidden = true; $("#rest").innerHTML = "";
    if (!quiet) { move(300); seek(); await wait(500); }
    for (const s of r.steps) {
      if (my !== turn) return;
      left = s.left; move();
      $("#clues").insertAdjacentHTML("beforeend", `<li>${C.esc(s.label)} <b>${s.left.length}곳</b></li>`);
      await wait(1000);
    }
    if (my !== turn) return;
    left = r.left; move(300);
    const n = C.esc(name), q = list[left[0]], N = left.length;
    const m = {
      exact: `AI가 말한 주소에 ${josa(n, "이", "가")} 있습니다.${r.telSaid && !r.telOk ? " <strong>그런데 AI가 말한 전화번호는 정부 자료에 있는 번호와 다릅니다.</strong> 아래 번호로 먼저 걸어 보세요." : r.telOk ? " 전화번호도 맞습니다." : ""}`,
      tel: `전화번호가 정부 자료와 같은 곳입니다.${r.road ? " <strong>AI가 말한 주소는 정부 자료에 있는 주소와 다르니</strong> 전화해서 위치를 물어보세요." : ""}`,
      wrong: `<strong>정부 자료를 보면 AI가 말한 주소에는 ${josa(n, "이", "가")} 없습니다.</strong> ${N === 1 ? "그 지역에는 아래 한 곳만 있습니다. 최근에 옮긴 곳일 수도 있으니 전화해서 물어보세요." : `이름과 지역이 맞는 곳은 ${N}곳 남았습니다. AI에게 주소를 다시 물어보세요.`}`,
      away: `<strong>정부 자료를 보면 ${C.esc(r.away)}에는 ${josa(n, "이", "가")} 없습니다.</strong> AI가 지역을 잘못 말했거나, 다른 이름의 병원일 수 있습니다.${N === 1 && r.steps.length ? ` ${C.esc([...c.sido].join(", "))}에는 아래 한 곳만 있습니다.` : ""}`,
      one: `AI가 말한 지역에 ${josa(n, "은", "는")} 한 곳뿐입니다. 도로명 주소까지 물어보면 더 확실합니다.`,
      some: `AI가 말한 지역에 ${N}곳이 있습니다. AI에게 도로명 주소와 전화번호를 물어보면 한 곳을 찾을 수 있습니다.`,
      blind: "이 답에는 지역이나 주소, 전화번호가 없습니다. 아래 문장으로 다시 물어보세요.",
    }[r.end];
    if (quiet && (r.end === "blind" || r.end === "wrong" || r.end === "away")) { left = list.map((_, i) => i); $("#clues").innerHTML = ""; move(300); return done(""); }
    done(m, r.end);
  }

  /* AI가 참고한 페이지의 제목에 적힌 지역으로 좁힌다 */
  let book = null;
  const same = (n) => root.Match.key(n).replace(/의원$/, "");
  const trace = async (n) => {
    try { book = book || (await C.get("source.json")); } catch { return null; }
    const k = Object.keys(book).find((x) => same(x) === same(n));
    return k ? book[k][0] : null;
  };
  const day = (w) => { const [y, m, d] = w.split("-"); return `${y}년 ${+m}월 ${+d}일`; };
  function clue(e, mine) {
    $("#trace").hidden = !e;
    if (!e) return;
    // 이용자가 넣은 이름이면 GenRank.com에 있는 답과 다른 곳일 수 있으므로 고르지 않고 알려만 준다
    $("#tracehead").textContent = mine ? `AI가 ${e.region}에 있는 ${josa(name, "을", "를")} 말한 적이 있습니다` : "AI가 참고한 페이지에 지역이 적혀 있었습니다";
    const word = e.region.split(" ").pop().replace(/[시군구]$/, ""), E = C.esc;
    if (!/^https?:/.test(e.url)) e = { ...e, url: "#" };
    const t = E(e.title), i = t.indexOf(word);
    $("#tracepage").innerHTML = `<a href="${E(e.url)}" rel="nofollow noopener">${i < 0 ? t : `${t.slice(0, i)}<em>${word}</em>${t.slice(i + word.length)}`}</a>`;
    $("#tracelist").innerHTML = `<div><dt>AI가 받은 질문</dt><dd><a href="https://www.genrank.com/ko-kr/q/${encodeURIComponent(e.q)}">${E(e.text)}</a></dd></div><div><dt>답한 AI</dt><dd>${E(e.model)}, ${day(e.week)} 주</dd></div><div><dt>찾은 곳</dt><dd>${E(e.region)}에 있는 ${E(josa(name, "은", "는"))} 한 곳입니다.</dd></div>`;
    $("#tracesaw").textContent = e.ok ? `이 페이지에 그 이름이 있는 것을 ${day(e.ok)}에 직접 열어 확인했습니다.` : "이 페이지에 그 이름이 있는지는 아직 확인하지 못했습니다. 눌러서 확인해 보세요.";
    if (mine) $("#tracesaw").textContent += " 내가 추천받은 곳과 다른 곳일 수 있으니 AI에게 주소를 다시 물어보세요.";
  }
  async function follow(e) {
    const my = turn, c = root.Clue.read(e.title, [], (await base()).gu), r = root.Clue.narrow(list, c);
    if (r.end !== "one") return clue(null);
    await wait(1900);
    if (my !== turn) return;
    left = r.left; far = true; move(1300);
    $("#clues").innerHTML = `<li>${C.esc(e.region)} <b>1곳</b></li>`;
    done("", "traced");
  }

  // 자료를 받기 전에는 좁히는 단추를 누를 수 없다
  const ready = (on) => ["#right", "#false", "#here", "#narrow .go"].forEach((k) => ($(k).disabled = !on));

  /* 이름 하나를 연다. hint는 그 이름이 적힌 줄이다 */
  async function open(n, hint, mine) {
    const my = ++turn, late = setTimeout(() => ($("#slow").hidden = false), 4000);
    $("#finder").classList.remove("off"); $("#second").value = ""; ready(false);
    let f;
    let way = null;
    try { [f, , way] = await Promise.all([C.find(n), base().then((m) => (dots = m.dots)), trace(n)]); } catch {
      clearTimeout(late); $("#slow").hidden = true; clue(null);
      if (my !== turn) return;
      $("#head").textContent = "정부 자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요."; $("#told").hidden = false; $("#askback").hidden = true;
      $("#told").innerHTML = '<button type="button" class="go">다시 불러오기</button>'; $("#told").firstChild.onclick = () => open(n, hint, mine);
      return;
    }
    clearTimeout(late); $("#slow").hidden = true;
    if (my !== turn) return;
    name = n.replace(/\s*\([^)]*\)/g, "").trim(); list = f.pool || f.hit;
    if (list.length && new Set(list.map((r) => r[1])).size === 1) name = list[0][1]; // 본치과처럼 줄여 적어도 정부 자료의 이름으로 부른다
    left = list.map((_, i) => i); near = null; glow = list.map(() => 0); view = FULL; far = false; ready(list.length > 1);
    $("#clues").innerHTML = "";
    if (!list.length) {
      clue(null); $("#num").textContent = "0"; paint(); done("");
      $("#head").innerHTML = `${josa(C.esc(name), "은", "는")} 정부 자료에서 찾지 못했습니다`; $("#askback").hidden = $("#here").hidden = true;
      return;
    }
    if (list.length < 2) $("#head").innerHTML = `${josa(C.esc(name), "은", "는")} 전국에 한 곳입니다`;
    $("#ask2").textContent = `방금 추천한 ${josa(name, "은", "는")} 어디에 있는 곳인가요? 도로명 주소와 전화번호를 알려 주세요.`;
    move(900); done(""); setTimeout(zoom, 1200);
    if (list.length < 2) way = null;
    clue(way, mine);
    if (hint && list.length > 1) {
      await second(hint, true);
      if (mine && my <= turn && left.length < list.length) clue(null); // 붙여 넣은 답에 지역이 있으면 그 지역만 보여 준다
    }
    if (way && !mine && my <= turn && left.length > 1) follow(way);
  }
  function setup() {
    cv = $("#map"); g = cv.getContext("2d");
    new ResizeObserver(() => { cv.width = 0; paint(); }).observe(cv);
    $("#undo").onclick = () => { reset(); };
    $("#narrow").onsubmit = (e) => { e.preventDefault(); const t = $("#second").value.trim(); if (t) second(t); else { $("#told").hidden = false; $("#told").textContent = "AI가 다시 해 준 답을 먼저 붙여 넣으세요."; } };
    $("#copyask").onclick = async (e) => {
      try { await navigator.clipboard.writeText($("#ask2").textContent); e.target.textContent = "복사했습니다"; } catch { e.target.textContent = "길게 눌러 복사해 주세요"; }
      setTimeout(() => (e.target.textContent = "문장 복사하기"), 2500);
    };
    // 예시 문장은 이 앱이 정부 자료의 주소를 넣어 지은 것이다
    $("#right").onclick = () => { const q = list[(list.length * 0.37) | 0]; $("#second").value = `${josa(name, "은", "는")} ${q[3]}에 있습니다.${C.tel(q) ? ` 전화번호는 ${C.tel(q)}입니다.` : ""}`; second($("#second").value); };
    $("#false").onclick = () => { const q = list[(list.length * 0.37) | 0], w = q[3].split(",")[0]; $("#second").value = `${josa(name, "은", "는")} ${w.replace(/\d+(-\d+)?$/, "9999")}에 있습니다.`; second($("#second").value); };
    $("#here").onclick = (e) => {
      const b = e.target, t = b.textContent;
      if (!navigator.geolocation) { b.textContent = "이 브라우저에서는 위치를 알 수 없습니다"; return; }
      b.textContent = "위치를 확인하고 있습니다";
      navigator.geolocation.getCurrentPosition((p) => { b.textContent = t; near = [p.coords.longitude, p.coords.latitude]; rest(); }, () => { b.textContent = "위치를 받지 못했습니다. 지역을 골라 주세요"; setTimeout(() => (b.textContent = t), 3500); }, { timeout: 10000 });
    };
  }
  root.Finder = { open, setup, seek };
})(window);
