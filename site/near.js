/* 첫 화면: 사는 곳을 고르면 AI가 말한 병원이 얼마나 가까운지 센다. 고른 곳과 붙여 넣은 글은 서버로 보내지 않는다. */
(() => {
  const $ = (s) => document.querySelector(s), C = window.Check, E = C.esc, still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const K = Math.cos(36.2 * Math.PI / 180), km = (a, b) => Math.hypot((a[0] - b[0]) * 111.3 * K, (a[1] - b[1]) * 111.3);
  const josa = (s, a, b) => { const c = s.charCodeAt(s.length - 1) - 0xac00; return s + (c >= 0 && c < 11172 && c % 28 ? a : b); };
  const GR = "https://www.genrank.com/ko-kr/", DAY = (w) => { const [, m, d] = w.split("-"); return `${+m}월 ${+d}일`; };
  let D = null, me = null, dots = [], raf = 0, seq = 0;
  const sido = $("#sido"), gu = $("#gu"), cv = $("#nearmap"), g = cv.getContext("2d"), qsel = $("#q");
  const short = (r) => r[1] || `${r[0]}시`, full = (r) => (r[1] ? `${r[0]} ${r[1]}` : `${r[0]}시`);
  const near = (p) => p.l.some((x) => km(x, me.slice(2)) <= D.km);

  /* 지도: 작은 점은 전국 의료기관, 붉은 점은 AI가 말한 곳, 원은 고른 곳에서 30km */
  let ring = 0, on = [];
  function paint() {
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (!w) return;
    if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const v = [125.9, 33.05, 130.0, 38.65], s = Math.min(w / ((v[2] - v[0]) * K), h / (v[3] - v[1])), ox = (w - (v[2] - v[0]) * K * s) / 2, oy = (h - (v[3] - v[1]) * s) / 2;
    const at = ([x, y]) => [ox + (x - v[0]) * K * s, oy + (v[3] - y) * s];
    g.fillStyle = "rgba(22,27,34,.2)";
    for (let i = 0; i < dots.length; i += 2) { const [x, y] = at([dots[i] / 100, dots[i + 1] / 100]); g.fillRect(x - 0.8, y - 0.8, 1.6, 1.6); }
    if (!D || !me) return;
    const c = at(me.slice(2)), r = D.km / 111.3 * s * ring;
    for (const p of D.places) { if (!p.r) continue; const a = p.l[0]; if (!a) continue; const [x, y] = at(a), inn = near(p); g.fillStyle = inn ? "#c8321a" : "rgba(200,50,26,.38)"; g.beginPath(); g.arc(x, y, inn ? 3.4 : 2.3, 0, 7); g.fill(); }
    g.strokeStyle = "#161b22"; g.lineWidth = 2; g.beginPath(); g.arc(c[0], c[1], r, 0, 7); g.stroke();
    if (ring < 0.95) return;
    const t = short(me), left = c[0] > w * 0.55; // 이름은 바다 쪽에 적는다
    g.font = '700 18px "IBM Plex Sans KR",sans-serif'; g.textAlign = "center"; g.lineWidth = 6; g.strokeStyle = "#e8ede8"; g.fillStyle = "#161b22";
    const tw = g.measureText(t).width / 2, tx = Math.min(w - tw - 6, Math.max(tw + 6, c[0])), ty = c[1] - r - 10 > 18 ? c[1] - r - 10 : c[1] + r + 24;
    g.strokeText(t, tx, ty); g.fillText(t, tx, ty);
  }
  function draw() {
    cancelAnimationFrame(raf);
    const t0 = performance.now();
    const tick = (t) => { const k = still ? 1 : Math.min(1, Math.max(0, (t - t0) / 700)); ring = 1 + (1 - k) ** 3 * 2.2; paint(); if (k < 1) raf = requestAnimationFrame(tick); else { ring = 1; paint(); } };
    raf = requestAnimationFrame(tick);
  }

  /* 100개 중 몇 개꼴인지 말한다 */
  function share(k, n) {
    if (!k) return ["하나도 없었습니다", 0];
    const p = Math.round(100 * k / n);
    return p < 1 ? ["1개도 되지 않습니다", 0] : [`${p}개`, p];
  }
  function count() {
    const hit = D.answers.filter((a) => a[3].some((i) => near(D.places[i]))), n = D.answers.length, k = hit.length, [t, p] = share(k, n), S = E(short(me));
    $("#verdict").innerHTML = !k ? `${S}에 산다고 말하지 않으면, 가까운 병원을 말한 답은 <em>${t}</em>`
      : `${S}에 산다고 말하지 않으면, AI의 답 100개 중 <em>${t}</em>${p < 1 ? "" : p < 50 ? "만" : "가"} 가까운 병원을 말했습니다`;
    $("#basis").textContent = `4주 동안 나온 답 ${n}개 중 ${k}개입니다. ${short(me)} 가운데에서 30km 안에 있는 병원과 요양원을 이 앱이 정부 자료의 주소로 찾아 셌습니다.`;
    document.querySelectorAll(".here").forEach((x) => (x.textContent = short(me)));
    // 주마다, AI마다
    $("#byweek").innerHTML = D.weeks.map((w, i) => [w, D.answers.filter((a) => a[1] === i).length, hit.filter((a) => a[1] === i).length]).reverse().map(([w, a, b], i) => `<li><span class="name">${i ? "" : "이번 주, "}${DAY(w)}</span><span>답 ${a}개 중</span><b>${b}개</b></li>`).join("");
    $("#bymodel").innerHTML = D.models.map((m, i) => [m, D.answers.filter((a) => a[2] === i).length, hit.filter((a) => a[2] === i).length]).sort((x, y) => y[2] / y[1] - x[2] / x[1]).map(([m, a, b]) => `<li><span class="name">${E(m)}</span><span>답 ${a}개 중</span><b>${b}개</b></li>`).join("");
    // 가까운 곳
    const seen = new Map();
    D.places.forEach((p, i) => {
      if (!near(p)) return;
      const as = D.answers.filter((a) => a[3].includes(i)), id = p.r ? p.r[1] + p.r[3] : Match.key(p.n).replace(/의원$/, ""), o = seen.get(id);
      if (o) { o.as = o.as.concat(as); return; }
      seen.set(id, { p, as, d: Math.min(...p.l.map((x) => km(x, me.slice(2)))) });
    });
    const l = [...seen.values()].sort((a, b) => !!b.p.r - !!a.p.r || a.d - b.d), one = l.filter((x) => x.p.r).length;
    const row = ({ p, as, d }) => {
      const qs = [...new Set(as.map((a) => a[0]))], q = qs[0], t = p.r && C.tel(p.r), nn = p.r ? 0 : p.l.filter((x) => km(x, me.slice(2)) <= D.km).length;
      return `<li><div class="name">${E(p.r ? p.r[1] : p.n)}</div><p class="addr">${p.r ? `${E(p.r[3])}` : `이 이름을 쓰는 곳이 전국에 ${p.l.length}곳 있고, 그중 ${nn}곳이 가까이 있습니다.`}</p><p class="fine">AI가 받은 질문 <a href="${GR}q/${encodeURIComponent(D.qs[q][0])}">${E(D.qs[q][1])}</a>${qs.length > 1 ? ` 외 ${qs.length - 1}개` : ""}</p><div class="acts">${p.r ? (t ? `<a class="tel" href="tel:${t.replace(/\D/g, "")}">${E(t)} 전화하기</a>` : "") : `<a class="tel" href="which/?n=${encodeURIComponent(p.n)}">AI가 말한 곳인지 확인하기</a>`}<a href="${GR}e/${encodeURIComponent(p.s)}">GenRank.com에서 보기</a></div></li>`;
    };
    const list = $("#nearlist");
    list.innerHTML = l.slice(0, 4).map(row).join("");
    $("#nearhead").innerHTML = l.length ? `AI가 말한 ${S} 근처의 곳` : `AI가 말한 ${S} 근처의 곳은 없습니다`;
    $("#nearnote").textContent = l.length ? `정부 자료에서 한 곳으로 확인된 이름 ${one}개를 가까운 순서로 먼저 보여 드립니다. 잘하는 순서가 아닙니다.` : "이웃한 큰 도시를 골라 보거나, 아래 문장으로 AI에게 다시 물어보세요.";
    const more = $("#nearmore"); more.hidden = l.length <= 4; more.textContent = `나머지 ${l.length - 4}개 더 보기`;
    more.onclick = () => { list.innerHTML = l.map(row).join(""); more.hidden = true; };
  }
  function prompt() {
    const q = D.qs[+qsel.value], a = D.answers.filter((x) => x[0] === +qsel.value), k = a.filter((x) => x[3].some((i) => near(D.places[i]))).length;
    $("#ask").textContent = `${full(me)}에서 ${q[1].replace(/([^.?!])$/, "$1.")} 이름과 도로명 주소, 전화번호를 함께 알려 줘.`;
    $("#qcount").innerHTML = `사는 곳을 말하지 않은 <a href="${GR}q/${encodeURIComponent(q[0])}">이 질문의 답</a> ${a.length}개 중에는 ${k ? `${k}개가` : "하나도"} ${E(short(me))} 근처를 말${k ? "했습니다" : "하지 않았습니다"}.`;
  }
  function pick(r, quiet) {
    me = r;
    sido.value = r[0]; fill(); gu.value = r[1];
    try { if (!quiet) localStorage.setItem("home", JSON.stringify(r.slice(0, 2))); } catch { /* 저장하지 못해도 쓸 수 있다 */ }
    if (!quiet) history.replaceState(null, "", `?a=${encodeURIComponent(r.slice(0, 2).join(" ").trim())}`);
    seq++; $("#checked").hidden = true; $("#tip").textContent = "";
    count(); prompt(); draw();
    cv.setAttribute("aria-label", `전국 지도에 AI가 말한 병원의 위치와 ${short(r)}에서 30km 안을 표시했습니다.`);
  }
  function fill() {
    const l = D.gu.filter((x) => x[0] === sido.value);
    gu.innerHTML = l.map((x) => `<option value="${E(x[1])}">${E(x[1] || "전체")}</option>`).join(""); gu.disabled = l.length < 2;
  }

  /* AI가 다시 해 준 답에 나온 이름이 고른 곳 가까이에 있는지 하나씩 확인한다 */
  async function check(text, sample) {
    const my = ++seq, tip = $("#tip"), box = $("#answer"), b = $("#go");
    if (!text.trim()) { tip.textContent = "AI가 다시 해 준 답이나 병원 이름을 먼저 붙여 넣으세요."; box.setAttribute("aria-invalid", "true"); box.focus(); return; }
    box.removeAttribute("aria-invalid"); b.disabled = true; b.textContent = "확인하고 있습니다"; tip.textContent = "정부 자료와 맞춰 보고 있습니다."; $("#checked").hidden = true;
    const end = (t) => { if (my !== seq) return; b.disabled = false; b.textContent = "가까운 곳인지 확인하기"; tip.textContent = t || ""; };
    const names = C.names(text, D.places.map((p) => p.n));
    if (!names.length) return end("병원이나 요양원 이름을 찾지 못했습니다. 이름만 한 줄에 하나씩 적어 보세요.");
    let vocab, found;
    try { vocab = (await C.get("r/map.json")).gu; found = await Promise.all(names.map((n) => C.find(n))); } catch { b.disabled = false; return end("정부 자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요."); }
    if (my !== seq) { b.disabled = false; b.textContent = "가까운 곳인지 확인하기"; return; }
    const S = E(short(me)), dist = (h) => (h[10] && h[10].length ? km(h[10], me.slice(2)) : Clue.region(h).sido === me[0] ? 0 : 999);
    const rank = { near: 0, wrong: 1, far: 2, none: 3 }, city = (h) => { const r = Clue.region(h); return [r.sido, r.si, r.gu].filter(Boolean).join(" "); };
    const out = names.map((n, i) => {
      const f = found[i], N = E(n);
      if (f.how === "none") return { n, k: "none", t: "정부 자료에서 이 이름을 찾지 못했습니다. AI에게 정식 이름과 주소를 다시 물어보세요." };
      const pool = f.pool, c = Clue.read(C.around(text, n, names), [...new Set(pool.map((q) => q[1]))], vocab), r = Clue.narrow(pool, c);
      const close = pool.map((h) => [h, dist(h)]).filter((x) => x[1] <= D.km).sort((a, b) => a[1] - b[1]);
      if (r.end === "exact" || r.end === "tel") { const h = pool[r.left[0]], d = dist(h); return { n, k: d <= D.km ? "near" : "far", h, t: `${r.end === "exact" ? "AI가 말한 주소" : "AI가 말한 전화번호"}가 정부 자료와 같습니다.${r.end === "exact" && r.telSaid && !r.telOk ? " 전화번호는 정부 자료와 다르니 아래 번호로 걸어 보세요." : ""}${d > D.km ? ` ${S}에서 ${Math.round(d)}km 떨어져 있습니다.` : ""}` }; }
      if (r.end === "wrong") return { n, k: "wrong", h: close.length === 1 ? close[0][0] : null, t: `AI가 말한 주소에는 이 병원이 없습니다. ${close.length === 1 ? `${S} 근처에는 아래 한 곳만 있습니다.` : close.length ? `${S} 근처에는 같은 이름이 ${close.length}곳 있습니다.` : `${S} 근처에는 이 이름을 쓰는 곳이 없습니다.`}`, more: close.length > 1 };
      if (close.length === 1) return { n, k: "near", h: close[0][0], t: pool.length > 1 ? `이 이름을 쓰는 전국 ${pool.length}곳 가운데 ${S} 근처에는 한 곳만 있습니다.` : `${S} 근처에 있습니다.` };
      if (close.length) return { n, k: "near", t: `${S} 근처에 같은 이름이 ${close.length}곳 있습니다. AI에게 도로명 주소를 물어보세요.`, more: true };
      return { n, k: "far", t: pool.length > 1 ? `${S} 근처에는 없습니다. 이 이름은 전국에 ${pool.length}곳이 씁니다.` : `${S} 근처가 아니라 ${E(city(pool[0]))}에 있습니다.` };
    }).sort((a, b) => rank[a.k] - rank[b.k]);
    const ok = out.filter((x) => x.k === "near").length, bad = out.filter((x) => x.k === "wrong").length;
    $("#sum").innerHTML = (names.length === 1 ? (bad ? `AI가 말한 주소에 ${E(josa(names[0], "이", "가"))} <em>없습니다</em>` : ok ? `${E(names[0])}은(는) <em>${S} 근처</em>에 있습니다`.replace("은(는)", josa(names[0], "은", "는").slice(-1)) : `${E(names[0])}은(는) ${S} 근처에서 <em>찾지 못했습니다</em>`.replace("은(는)", josa(names[0], "은", "는").slice(-1)))
      : ok ? `AI가 말한 ${names.length}곳 중 <em>${ok}곳</em>이 ${S} 근처에 있습니다` : `AI가 말한 ${names.length}곳 중 ${S} 근처에 있는 곳은 <em>없습니다</em>`) + (bad && names.length > 1 ? `<br>${bad}곳은 AI가 말한 주소에 없습니다` : "");
    $("#from").textContent = sample || ""; $("#from").hidden = !sample;
    const mark = { near: "근처", wrong: "주소 다름", far: "먼 곳", none: "못 찾음" };
    $("#result").innerHTML = out.map((x) => `<li class="${x.k}"><div class="name">${E(x.n)}<span class="tag">${mark[x.k]}</span></div><p>${x.t}</p>${x.more ? `<div class="acts"><a class="tel" href="which/?n=${encodeURIComponent(x.n)}">어느 곳인지 찾기</a></div>` : ""}<div class="reg"></div></li>`).join("");
    [...$("#result").children].forEach((li, i) => { if (out[i].h) C.show(li.querySelector(".reg"), out[i].n, out[i].h); });
    end(); $("#checked").hidden = false; $("#checked").scrollIntoView({ block: "start" });
  }
  // 고른 질문에 AI가 실제로 낸 가장 최근 답을 가져온다
  async function real() {
    const q = +qsel.value, l = D.answers.filter((a) => a[0] === q && a[3].length > 1).sort((a, b) => b[1] - a[1] || b[3].length - a[3].length), a = l[0];
    if (!a) { $("#tip").textContent = "이 질문에는 보여 드릴 답이 없습니다. 다른 질문을 골라 보세요."; return; }
    $("#answer").value = a[3].map((i) => D.places[i].n).join("\n");
    check($("#answer").value, `${DAY(D.weeks[a[1]])} 주에 ${josa(D.models[a[2]], "이", "가")} “${D.qs[q][1]}”라는 질문에 실제로 말한 이름입니다. 이 질문에는 사는 곳이 들어 있지 않습니다.`);
  }

  const say = (b, t, back) => { b.textContent = t; setTimeout(() => (b.textContent = back), 2500); };
  function wire() {
    sido.onchange = () => { fill(); pick(D.gu.find((x) => x[0] === sido.value && x[1] === gu.value)); };
    gu.onchange = () => pick(D.gu.find((x) => x[0] === sido.value && x[1] === gu.value));
    qsel.onchange = prompt;
    $("#copyask").onclick = async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText($("#ask").textContent); say(b, "복사했습니다", "문장 복사하기"); } catch { say(b, "길게 눌러 복사해 주세요", "문장 복사하기"); } };
    $("#again").onsubmit = (e) => { e.preventDefault(); check($("#answer").value); };
    $("#sample").onclick = real;
    $("#locate").onclick = (e) => {
      const b = e.currentTarget, t = "지금 있는 곳으로 고르기";
      if (!navigator.geolocation) return say(b, "이 브라우저에서는 위치를 알 수 없습니다", t);
      b.textContent = "위치를 확인하고 있습니다";
      navigator.geolocation.getCurrentPosition((p) => { b.textContent = t; const x = [p.coords.longitude, p.coords.latitude]; pick(D.gu.slice().sort((a, c) => km(a.slice(2), x) - km(c.slice(2), x))[0]); }, () => say(b, "위치를 받지 못했습니다. 위에서 골라 주세요", t), { timeout: 10000 });
    };
    new ResizeObserver(() => { cv.width = 0; paint(); }).observe(cv);
  }
  async function start() {
    // 예전 주소로 들어온 이름 찾기는 옮긴 화면으로 보낸다
    if (/[?&][nt]=/.test(location.search)) return location.replace(`which/${location.search}`);
    C.mountSaved();
    C.get("r/map.json").then((m) => { dots = m.dots; paint(); }).catch(() => (cv.hidden = true));
    try { D = await C.get("near.json"); } catch {
      $("#tip0").innerHTML = '새로 셀 자료를 불러오지 못했습니다. <button type="button" class="alt">다시 불러오기</button>'; $("#tip0").hidden = false;
      $("#tip0 button").onclick = () => { $("#tip0").hidden = true; start(); }; return;
    }
    [sido, gu, qsel, $("#go"), $("#sample"), $("#locate"), $("#copyask")].forEach((x) => (x.disabled = false));
    wire();
    let was = new URLSearchParams(location.search).get("a"), keep = !!was;
    if (!was) try { const s = JSON.parse(localStorage.getItem("home")); if (Array.isArray(s)) { was = s.join(" ").trim(); keep = true; } } catch { /* 저장한 곳이 없다 */ }
    const r = was && D.gu.find((x) => `${x[0]} ${x[1]}`.trim() === was);
    pick(r || D.gu.find((x) => x[0] === "강원" && x[1] === "강릉시"), !(r && keep));
  }
  start();
})();
