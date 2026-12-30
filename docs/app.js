/* 두 번째 대답: 질문 화면. 붙여 넣은 글은 서버로 보내지 않는다. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const norm = (s) => s.toLowerCase().replace(/\([^)]*\)/g, "").replace(/[\s·.,'"’“”\-_/&]/g, "");
  const day = (w) => { const [, m, d] = w.split("-"); return `${+m}월 ${+d}일 주`; };
  const ENTITY = "https://www.genrank.com/ko-kr/e/";
  const box = $("#data");
  if ($("#start")) return home();
  if (!box) return;
  let D = JSON.parse(box.textContent);
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const S = ["M3 4H21", "M12 4V20", "M12 11H19", "M6 10V20", "M2 20H22"];
  const marks = (n) => {
    let h = "";
    for (let i = 0; i < n; i += 5) h += `<svg viewBox="0 0 24 24" aria-hidden="true">${S.slice(0, Math.min(5, n - i)).map((d) => `<path d="${d}"/>`).join("")}</svg>`;
    return h;
  };
  const pool = () => D.answers.filter((a) => a !== (mine && mine.self));
  const counts = () => { const c = {}; pool().forEach((a) => new Set(a.n).forEach((i) => (c[i] = (c[i] || 0) + 1))); return c; };

  /* 답에서 이름 찾기 */
  function read(text) {
    const t = norm(text);
    const hit = D.names.map((x, i) => [i, norm(x[1])]).filter(([, k]) => k.length > 1 && t.includes(k));
    // 더 긴 이름 안에 든 짧은 이름은 뺀다
    const found = hit.filter(([i, k]) => !hit.some(([j, l]) => j !== i && l.length > k.length && l.includes(k) && t.split(l).join("").indexOf(k) < 0)).map(([i]) => i);
    const known = hit.map(([, k]) => k);
    const extra = new Set();
    const add = (s) => {
      s = s.replace(/[*#`:]/g, "").replace(/\s+/g, " ").trim();
      const k = norm(s);
      if (k.length < 2 || s.length > 24 || /[다요까][.?!]?$/.test(s)) return;
      if (!known.some((x) => k.includes(x) || x.includes(k))) extra.add(s);
    };
    for (const m of text.matchAll(/^\s*(?:\d+[.)]|[-*•])\s+\**([^\n:*(,]{2,30})/gm)) add(m[1]);
    const bare = text.trim();
    if (!extra.size && !found.length && bare.length < 200) bare.split(/[\n,]/).forEach(add);
    return { found, extra: [...extra] };
  }

  const out = $("#result"), now = $("#now"), list = $("#mine"), say = $("#verdict"), after = $("#after");
  let mine = null, timer = 0;
  function row(name, slug, n, final) {
    const T = pool().length;
    const link = slug ? `<a href="${ENTITY}${encodeURIComponent(slug)}">${esc(name)}</a>` : esc(name);
    let next = "";
    if (final && !slug) next = `<div class="next"><button type="button" class="rm" data-x="${esc(name)}">업체 이름이 아니라면 빼기</button></div>`;
    return `<li class="${final && !n ? "zero" : ""}"><div class="name">${link}</div><div class="marks">${marks(n)}</div><div class="cnt">답 ${T}개 중 ${n}개</div>${next}</li>`;
  }
  function draw(c, final) {
    const rows = mine.found.map((i) => [D.names[i][1], D.names[i][0], c[i] || 0]).concat(mine.extra.map((s) => [s, "", 0]));
    if (final) rows.sort((a, b) => b[2] - a[2]);
    list.innerHTML = rows.map((r) => row(...r, final)).join("");
  }
  function finish() {
    const c = counts(), T = pool().length, all = mine.found.length + mine.extra.length;
    const keep = mine.found.filter((i) => c[i] >= T / 2);
    const best = mine.found.slice().sort((a, b) => (c[b] || 0) - (c[a] || 0))[0];
    draw(c, true);
    now.textContent = "";
    if (window.Check && D.reg) list.querySelectorAll("li").forEach((li) => {
      const n = li.querySelector(".name").textContent;
      if (!Match.isPlace(n)) return;
      li.insertAdjacentHTML("beforeend", '<div class="reg"></div>'); Check.fill(li, n);
    });
    say.innerHTML = keep.length
      ? `추천받은 이름 ${all}개 중 <em>${keep.length}개</em>가 다른 답 절반 이상에도 나왔습니다.`
      : best !== undefined && c[best]
        ? `가장 자주 나온 ${esc(D.names[best][1])}도 답 ${T}개 중 <em>${c[best]}개</em>에만 나왔습니다.`
        : `추천받은 이름은 다른 답에 <em>한 번도 나오지 않았습니다.</em>`;
    const have = new Set(mine.found);
    const miss = Object.entries(c).filter(([i, n]) => !have.has(+i) && n >= Math.max(3, T / 4)).sort((a, b) => b[1] - a[1]).slice(0, 4);
    $("#missed").innerHTML = miss.length
      ? `<h3>받은 답에는 없지만 자주 나온 이름</h3><ul class="tally">${miss.map(([i, n]) => row(D.names[i][1], D.names[i][0], n, true)).join("")}</ul>` : "";
    const seen = new Map();
    mine.found.filter((i) => c[i]).sort((a, b) => c[b] - c[a]).forEach((i) => (D.cites[D.names[i][0]] || []).forEach((x) => /^https?:/.test(x[0]) && seen.set(x[0], x)));
    const pages = [...seen.values()].slice(0, 5);
    $("#pages").innerHTML = pages.length
      ? `<h3>AI가 이 이름을 말할 때 참고한 페이지</h3><ul class="qs">${pages.map((x) => `<li><a href="${esc(x[0])}" rel="nofollow noopener">${esc(x[1])}</a><small>${esc(x[2])}</small></li>`).join("")}</ul>` : "";
    after.hidden = false;
  }
  function run(text) {
    clearInterval(timer);
    let intro = "";
    if (text === "\u0000sample") {
      const ok = D.answers.filter((a) => a.n.length > 2);
      const a = ok[Math.floor(Math.random() * ok.length)];
      if (!a) return;
      text = a.n.map((i) => D.names[i][1]).join("\n");
      $("#answer").value = text;
      mine = { found: [...new Set(a.n)], extra: [], self: a };
      intro = `${day(a.w)}에 ${D.models[a.m]}에서 실제로 나온 답을 가져왔습니다. 나머지 답 ${pool().length}개에도 같은 이름이 나오는지 세어 봅니다.`;
    } else mine = read(text);
    out.hidden = false; after.hidden = true; $("#missed").innerHTML = ""; $("#intro").textContent = intro;
    if (!mine.found.length && !mine.extra.length) {
      say.textContent = "붙여 넣은 글에서 추천받은 이름을 찾지 못했습니다.";
      now.textContent = "업체나 제품 이름만 한 줄에 하나씩 적어 주세요."; list.innerHTML = "";
      return;
    }
    say.textContent = "AI의 답을 하나씩 넘기며 세고 있습니다.";
    out.scrollIntoView({ block: "start" });
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return finish();
    const c = {}, P = pool(); let k = 0;
    draw(c, false);
    timer = setInterval(() => {
      const a = P[k++];
      if (!a) { clearInterval(timer); return finish(); }
      new Set(a.n).forEach((i) => (c[i] = (c[i] || 0) + 1));
      now.innerHTML = `<b>${k}번째 답</b> ${day(a.w)}, ${esc(D.models[a.m])}<br>${a.n.length ? a.n.slice(0, 5).map((i) => esc(D.names[i][1])).join(", ") : "추천한 이름이 없습니다."}`;
      draw(c, false);
    }, 230);
  }
  $("#ask").addEventListener("submit", (e) => { e.preventDefault(); run($("#answer").value); });
  $("#sample").addEventListener("click", () => run("\u0000sample"));
  list.addEventListener("click", (e) => {
    const x = e.target.dataset && e.target.dataset.x;
    if (x !== undefined) { mine.extra = mine.extra.filter((s) => s !== x); mine.found.length + mine.extra.length ? finish() : (out.hidden = true); }
  });

  /* 다음 행동 */
  const memo = () => {
    const c = counts(), T = pool().length;
    const l = mine.found.map((i) => [D.names[i][1], c[i] || 0]).concat(mine.extra.map((s) => [s, 0])).sort((a, b) => b[1] - a[1]);
    return `${D.text}\nAI가 낸 다른 답 ${T}개 가운데 이 이름이 나온 횟수\n${l.map(([n, v]) => `${n}: ${v}번`).join("\n")}\n출처 GenRank.com, ${D.weeks[0]} 주까지 나온 답\n${location.href.split("#")[0]}`;
  };
  $("#copy").addEventListener("click", async (e) => {
    try { await navigator.clipboard.writeText(memo()); e.target.textContent = "복사했습니다"; }
    catch { e.target.textContent = "복사하지 못했습니다"; }
    setTimeout(() => (e.target.textContent = "결과 복사하기"), 2500);
  });
  $("#ics").addEventListener("click", () => {
    const d = new Date(D.weeks[0] + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 8);
    while (d < new Date()) d.setUTCDate(d.getUTCDate() + 7);
    const z = d.toISOString().slice(0, 10).replace(/-/g, "");
    const t = (s) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
    const s = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//second-answer//KO", "BEGIN:VEVENT", `UID:${D.slug}-${z}@second-answer`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART:${z}T000000Z`, `DTEND:${z}T001000Z`, `SUMMARY:${t("또 나오는지 확인하기: " + D.text)}`, `DESCRIPTION:${t(memo())}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([s], { type: "text/calendar" })); a.download = "second-answer.ics"; a.click();
  });

  /* 서버에서 최신 주를 받아 온다. 실패하면 화면에 알린다. */
  const live = $("#live");
  function adopt(r) {
    const names = [], at = {}, answers = [], cites = {}, models = {};
    r.weeks.slice().reverse().forEach((w) => { Object.assign(models, w.models); w.answers.forEach((a) => {
      const n = a.n.map(([s, m]) => { if (!(s in at)) { at[s] = names.length; names.push([s, m]); } 
        a.c.forEach((c) => { const l = (cites[s] = cites[s] || []); if (l.length < 4 && !l.some((x) => x[0] === c[0])) l.push(c); }); return at[s]; });
      answers.push({ w: w.week, m: a.m, n });
    }); });
    D = { ...D, names, answers, cites, models, weeks: r.weeks.map((w) => w.week) };
  }
  fetch(`${D.api}?q=${D.slug}`, { headers: { Authorization: `Bearer ${D.anon}` }, signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((r) => {
      const fresh = r.weeks[0].week > D.weeks[0];
      if (!mine && (r.weeks.length >= D.weeks.length || fresh)) adopt(r);
      live.textContent = fresh ? `${day(D.weeks[0])}의 새 답이 나와서, 답 ${D.answers.length}개로 셉니다.` : `${day(D.weeks[0])}에 나온 답까지 들어 있습니다.`;
    })
    .catch(() => { live.textContent = `지금은 새로 나온 답을 확인할 수 없어서, ${day(D.weeks[0])}까지 저장해 둔 답으로 셉니다.`; })
    .finally(() => {
      const t = sessionStorage.getItem("answer");
      if (t !== null && location.hash === "#run") { sessionStorage.removeItem("answer"); if (t !== "\u0000sample") $("#answer").value = t; run(t); }
    });

  /* 첫 화면: 정부 자료에서 찾기 */
  function home() {
    const C = window.Check, area = $("#answer"), list = $("#found"), say = $("#say"), also = $("#also");
    let index = null;
    const names = async () => (index = index || (await fetch("names.json").then((r) => (r.ok ? r.json() : Promise.reject()))));
    // 이름이 적힌 줄부터 다음 이름이 나오기 전까지를 그 이름의 단서로 본다
    const around = (text, n, all) => {
      const L = text.split("\n"), K = Match.key, at = L.findIndex((x) => K(x).includes(K(n)));
      if (at < 0) return text;
      let to = at + 1;
      while (to < L.length && !all.some((m) => m !== n && K(L[to]).includes(K(m)))) to++;
      return L.slice(at, to).join("\n");
    };
    async function go(text) {
      say.textContent = "추천받은 이름을 찾고 있습니다."; list.innerHTML = also.innerHTML = "";
      let idx = { q: {} };
      try { idx = await names(); } catch { /* 이름 목록이 없어도 정부 자료는 찾는다 */ }
      const slug = {};
      Object.values(idx.q).forEach(([, l]) => l.forEach((x) => (slug[x[0]] = x[2])));
      const got = C.names(text, Object.keys(slug));
      const fin = $("#finder");
      if (!got.length) {
        fin.classList.add("off");
        say.textContent = text.trim() ? "적으신 글에서 병원이나 요양원 이름을 찾지 못했습니다." : "추천받은 이름을 먼저 적어 주세요.";
        also.innerHTML = '<p>이름만 한 줄에 하나씩 적어 보세요. 노무사나 이사 업체처럼 다른 분야라면 <a href="c/">분야별로 보기</a>에서 확인할 수 있습니다.</p>';
        return;
      }
      list.innerHTML = got.map((n) => `<li><div class="name">${C.esc(n)}</div><div class="reg"></div>${slug[n] ? `<p class="fine gr"><a href="${ENTITY}${encodeURIComponent(slug[n])}">GenRank.com에서 이 이름이 나온 질문 보기</a></p>` : ""}</li>`).join("");
      const r = await Promise.all([...list.children].map((li, i) => C.fill(li, got[i])));
      const ok = r.filter((f) => f && f.how !== "none"), many = got.filter((_, i) => r[i] && r[i].pool && r[i].pool.length > 1);
      say.innerHTML = r.some((f) => !f) ? "정부 자료를 다 불러오지 못했습니다. 아래에서 다시 불러와 주세요."
        : !ok.length ? "정부 자료에서 같은 이름을 찾지 못했습니다."
        : many.length && got.length === 1 ? "이름만으로는 어느 곳인지 알 수 없습니다."
        : many.length ? `추천받은 ${got.length}곳 중 <em>${many.length}곳</em>은 이름만으로 어디인지 알 수 없습니다.`
        : `추천받은 ${got.length}곳 중 ${ok.length}곳을 정부 자료에서 찾았습니다.`;
      list.querySelectorAll(".which").forEach((a) => { const n = a.closest("li").querySelector(".name").textContent; a.onclick = (e) => { e.preventDefault(); Finder.open(n, around(text, n, got), true); Finder.seek(); }; });
      if (many.length) await Finder.open(many[0], around(text, many[0], got), true); else { fin.classList.add("off"); $("#out").scrollIntoView({ block: "start" }); }
      if (many.length) Finder.seek();
      let best = "", top = 0; // 이 답과 가장 가까운 질문
      for (const [q, [, l]] of Object.entries(idx.q)) { const n = l.filter((x) => got.includes(x[0])).length; if (n > top) { top = n; best = q; } }
      if (best && got.length > 2) {
        also.innerHTML = `<h3>AI가 다시 물어도 같은 곳을 말할까요?</h3><p>&ldquo;${C.esc(idx.q[best][0])}&rdquo;라는 질문에 여러 AI가 4주 동안 낸 답과 견주어 볼 수 있습니다.</p><p><a href="q/${best}/#run" id="more">추천받은 이름이 몇 번 나왔는지 보기</a></p>`;
        $("#more").addEventListener("click", () => sessionStorage.setItem("answer", text));
      }
    }
    Finder.setup();
    const first = document.querySelectorAll("#tries button");
    first.forEach((b) => (b.onclick = () => { first.forEach((x) => x.setAttribute("aria-pressed", x === b)); Finder.open(b.dataset.n); }));
    const query = new URLSearchParams(location.search), want = query.get("n"), week = query.get("t");
    if (week) { first.forEach((x) => x.setAttribute("aria-pressed", x.dataset.n === week)); Finder.open(week); Finder.seek(); } else if (want) { area.value = want; go(want); } else if (first[0]) Finder.open(first[0].dataset.n);
    $("#start").addEventListener("submit", (e) => { e.preventDefault(); go(area.value); });
    $("#sample").addEventListener("click", () => { area.value = $("#sampletext").textContent; go(area.value); });
    const draw = async () => {
      const l = C.saved(), sec = $("#saved");
      sec.hidden = !l.length;
      if (!l.length) return;
      let idx = null;
      try { idx = await names(); } catch { /* 아래에서 알린다 */ }
      const now = (n) => { let a = 0; Object.values(idx.q).forEach(([, x]) => x.forEach((y) => { if (y[0] === n) a += y[1]; })); return a; };
      $("#savedlist").innerHTML = l.map((s, i) => {
        const n = idx ? now(s.name) : null;
        return `<li><div class="name">${C.esc(s.r[1])}</div><div class="reg"><p class="addr">${C.esc(s.r[3])}</p><dl>${C.lines(s.r).map(([k, v]) => `<div><dt>${C.esc(k)}</dt><dd>${C.esc(v)}</dd></div>`).join("")}<div><dt>이번 주 AI의 답</dt><dd>${n === null ? "불러오지 못했습니다" : n ? `${day(idx.week)}에 나온 답 ${n}개가 이 이름을 말했습니다` : `${day(idx.week)}에 나온 답에는 이 이름이 없습니다`}</dd></div></dl><div class="acts">${C.tel(s.r) ? `<a class="call" href="tel:${C.tel(s.r).replace(/[^\d]/g, "")}">${C.esc(C.tel(s.r))} 전화하기</a>` : ""}<button type="button" class="alt" data-i="${i}">목록에서 빼기</button></div></div></li>`;
      }).join("");
    };
    $("#savedlist").addEventListener("click", (e) => { const i = e.target.dataset.i; if (i !== undefined) { const l = C.saved(); l.splice(+i, 1); C.store(l); draw(); } });
    $("#share").addEventListener("click", async (e) => {
      const t = C.saved().map((s) => `${s.r[1]}\n${s.r[3]}${C.tel(s.r) ? `\n${s.r[4]}` : ""}\n${C.lines(s.r).map(([k, v]) => `${k}: ${v}`).join("\n")}`).join("\n\n") + `\n\n출처 건강보험심사평가원, 국민건강보험공단 공공데이터\n${location.href.split("#")[0]}`;
      try { await navigator.clipboard.writeText(t); e.target.textContent = "복사했습니다"; } catch { e.target.textContent = "복사하지 못했습니다"; }
      setTimeout(() => (e.target.textContent = "가족에게 보낼 글로 복사하기"), 2500);
    });
    document.addEventListener("saved", draw);
    draw();
  }
})();
