/* 추천받은 이름을 정부 자료에서 찾아 보여 준다. 붙여 넣은 글은 서버로 보내지 않는다. */
((root) => {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const base = document.currentScript.src.replace(/check\.js.*$/, "");
  const cache = {}, files = {};
  // 여러 화면이 함께 쓰는 자료. 8초 안에 받지 못하면 실패로 본다
  const get = (f) => (files[f] = files[f] || fetch(base + f, { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status))).catch((e) => { delete files[f]; throw e; }));
  const load = (i) => (cache[i] = cache[i] || fetch(`${base}r/${i}.json`, { signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined })
    .then((r) => (r.status === 404 ? [] : r.ok ? r.json() : Promise.reject(r.status)))
    .catch((e) => { delete cache[i]; throw e; }));
  const find = (name) => root.Match.find(name, load);

  const ym = (s) => { const [y, m] = s.split("-"); return `${y}년 ${+m}월`; };
  const area = (r) => r[3].split(" ").slice(0, 2).join(" ");
  const id = (r) => `${r[1]}|${r[3]}|${r[4]}`;
  const tel = (r) => (/^(0\d{1,2}-|1\d{3}-\d{4}$)/.test(r[4]) ? r[4] : "");
  function lines(r) {
    if (r[0] === "l") return r[7].map(([k, g, d]) => [k, `평가등급 ${g} (${ym(d)} 평가)`]);
    const l = [["종류", r[2]]];
    if (r[5]) l.push(["개설 시기", ym(r[5])]);
    l.push(["전문의", r[7].length ? r[7].map(([k, n]) => `${k} ${n}명`).join(", ") : "자료에 적힌 전문의가 없습니다"]);
    if (r[8].length) l.push(["전문병원 지정", r[8].join(", ")]);
    if (r[9].length) l.push(["주말과 야간 진료", r[9].join(", ")]);
    return l;
  }
  const saved = () => { try { const l = JSON.parse(localStorage.getItem("saved") || "[]"); return Array.isArray(l) ? l : []; } catch { return []; } };
  const store = (l) => { try { localStorage.setItem("saved", JSON.stringify(l)); return true; } catch { return false; } };
  function facts(r) {
    const on = saved().some((s) => id(s.r) === id(r)), t = tel(r);
    return `<p class="who">${esc(r[1])}</p><p class="addr">${esc(r[3])}</p><dl>${lines(r).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
<div class="acts">${t ? `<a class="call" href="tel:${esc(t.replace(/[^\d]/g, ""))}">${esc(t)} 전화하기</a>` : ""}<a href="https://map.naver.com/p/search/${encodeURIComponent(r[0] === "l" ? `${area(r)} ${r[1]}` : `${r[3].split(",")[0]} ${r[1]}`)}" rel="noopener">지도에서 보기</a>${r[0] === "l" ? '<a href="https://www.longtermcare.or.kr/" rel="noopener">노인장기요양보험에서 전화번호 찾기</a>' : ""}<button type="button" class="alt keep" aria-pressed="${on}">${on ? "저장했습니다" : "내 목록에 저장하기"}</button></div>`;
  }
  function show(el, name, r) {
    el.innerHTML = facts(r);
    const k = el.querySelector(".keep");
    k.onclick = () => { toggle(name, r); const on = saved().some((s) => id(s.r) === id(r)); k.textContent = on ? "저장했습니다" : "내 목록에 저장하기"; k.setAttribute("aria-pressed", on); document.dispatchEvent(new Event("saved")); };
  }
  // 이름 하나를 찾아 li에 그린다
  async function fill(li, name) {
    const box = li.querySelector(".reg");
    box.innerHTML = '<p class="fine">정부 자료에서 찾고 있습니다.</p>';
    let f;
    try { f = await find(name); } catch {
      box.innerHTML = '<p class="fine">정부 자료를 불러오지 못했습니다. <button type="button" class="alt again">다시 불러오기</button></p>';
      box.querySelector(".again").onclick = () => fill(li, name);
      return null;
    }
    if (f.how === "none") {
      box.innerHTML = '<p class="state none">이 이름으로는 정부 자료에서 찾지 못했습니다.</p><p class="fine">없는 곳이라는 뜻은 아닙니다. 정식 이름이 다르거나 최근에 문을 열었을 수 있으니, AI에게 정식 이름과 주소를 다시 물어보세요.</p>';
      return f;
    }
    const other = f.how === "near" || root.Match.key(f.hit[0][1]) !== root.Match.key(name);
    if (f.hit.length === 1) {
      box.innerHTML = `<p class="state">${other ? `정부 자료에는 <b>${esc(f.hit[0][1])}</b>${/[가-힣]$/.test(f.hit[0][1]) && (f.hit[0][1].charCodeAt(f.hit[0][1].length - 1) - 0xac00) % 28 ? "으로" : "로"} 올라 있습니다.` : "정부 자료에 있는 곳입니다."}</p><div class="one"></div>`;
      show(box.querySelector(".one"), name, f.hit[0]);
    } else {
      box.innerHTML = `<p class="state many">같은 이름이 전국에 <b>${f.pool.length}곳</b> 있습니다.</p><p><a class="which" href="${base}which/?n=${encodeURIComponent(name)}">AI가 말한 곳이 어디인지 찾기</a></p>`;
    }
    return f;
  }
  function toggle(name, r) {
    const l = saved(), i = l.findIndex((s) => id(s.r) === id(r));
    i < 0 ? l.push({ name, r, at: new Date().toISOString().slice(0, 10) }) : l.splice(i, 1);
    store(l);
  }
  // 붙여 넣은 글에서 병원과 요양원 이름을 뽑는다. known은 AI가 말한 적이 있는 이름 목록
  function names(text, known) {
    const K = root.Match.key, t = K(text), out = [];
    const hit = known.map((n) => [n, K(n)]).filter(([n, k]) => k.length > 2 && t.includes(k) && root.Match.isPlace(n));
    hit.filter(([, k]) => !hit.some(([, l]) => l.length > k.length && l.includes(k) && !t.split(l).join("|").includes(k))).forEach(([n, k]) => { if (!out.some((o) => K(o) === k)) out.push(n); });
    const add = (s) => {
      s = s.replace(/[*#`:"']/g, "").replace(/\s+/g, " ").trim();
      const k = K(s);
      if (s.length < 3 || s.length > 26 || /[.!?]|(니다|세요|어요|아요|해요)(\s|$)/.test(s) || !root.Match.isPlace(s) || /(은|는|이|가|을|를|의|에|도|과|와)$/.test(s) && !/(치과|안과|내과|외과|학과|인과|아과|후과)$/.test(s) || /^(좋은|가까운|추천|유명한|근처|대학|종합|전문|일반|다른|큰|작은|이런|해당|여러|어느|동네|지역)?\s?(병원|의원|치과|안과|요양원)$/.test(s)) return;
      if (!out.some((o) => K(o).includes(k) || k.includes(K(o)))) out.push(s);
    };
    for (const m of text.matchAll(/^\s*(?:\d+[.)]|[-*•]|#+)\s*\**([^\n:*(,–]{2,30})/gm)) add(m[1]);
    for (const m of text.matchAll(/[0-9A-Za-z가-힣]{2,}(?:치과교정과치과의원|정신건강의학과의원|치과의원|치과병원|요양병원|요양원|병원|의원|정신건강의학과|정형외과|치과|안과)(?![가-힣]{2,})/g)) add(m[0]);
    if (text.trim().length < 200) text.split(/[\n,]/).forEach(add);
    return out.slice(0, 15);
  }
  /* 저장한 곳 목록. 저장한 이름과 정부 자료의 이름을 같은 방식으로 줄여서 이번 주 답과 견준다 */
  function mountSaved() {
    const sec = document.querySelector("#saved"), list = document.querySelector("#savedlist"), key = (n) => root.Match.key(n).replace(/의원$/, "");
    if (!sec) return;
    const draw = async () => {
      const l = saved();
      sec.hidden = !l.length;
      if (!l.length) return;
      let idx = null;
      try { idx = await get("names.json"); } catch { /* 아래에서 알린다 */ }
      const now = (s) => { const k = [key(s.name), key(s.r[1])]; let a = 0; Object.values(idx.q).forEach(([, x]) => x.forEach((y) => { if (k.includes(key(y[0]))) a += y[1]; })); return a; };
      const w = idx && idx.week.split("-");
      list.innerHTML = l.map((s, i) => {
        const n = idx ? now(s) : null, d = w && `${+w[1]}월 ${+w[2]}일 주`;
        return `<li><div class="name">${esc(s.r[1])}</div><div class="reg"><p class="addr">${esc(s.r[3])}</p><dl>${lines(s.r).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}<div><dt>이번 주 AI의 답</dt><dd>${n === null ? "불러오지 못했습니다" : n ? `${d}에 나온 답 ${n}개가 이 이름을 말했습니다` : `${d}에 나온 답에는 이 이름이 없습니다`}</dd></div></dl><div class="acts">${tel(s.r) ? `<a class="call" href="tel:${tel(s.r).replace(/[^\d]/g, "")}">${esc(tel(s.r))} 전화하기</a>` : ""}<button type="button" class="alt" data-i="${i}">목록에서 빼기</button></div></div></li>`;
      }).join("");
    };
    list.addEventListener("click", (e) => { const i = e.target.dataset.i; if (i !== undefined) { const l = saved(); l.splice(+i, 1); store(l); draw(); } });
    document.querySelector("#share").addEventListener("click", async (e) => {
      const t = saved().map((s) => `${s.r[1]}\n${s.r[3]}${tel(s.r) ? `\n${s.r[4]}` : ""}\n${lines(s.r).map(([k, v]) => `${k}: ${v}`).join("\n")}`).join("\n\n") + `\n\n출처 건강보험심사평가원, 국민건강보험공단 공공데이터\n${location.href.split("#")[0]}`;
      const b = e.target;
      try { await navigator.clipboard.writeText(t); b.textContent = "복사했습니다"; } catch { b.textContent = "복사하지 못했습니다"; }
      setTimeout(() => (b.textContent = "가족에게 보낼 글로 복사하기"), 2500);
    });
    document.addEventListener("saved", draw);
    draw();
  }
  // 이름이 적힌 곳부터 다음 이름이 나오기 전까지를 그 이름의 단서로 본다
  function around(text, n, all) {
    const re = (x) => new RegExp([...root.Match.key(x)].join("[^0-9A-Za-z가-힣]*"), "i"), m = re(n).exec(text);
    if (!m) return all.length > 1 ? "" : text;
    let from = text.lastIndexOf("\n", m.index) + 1, to = text.length;
    for (const o of all) {
      if (o === n) continue;
      for (const k of text.matchAll(new RegExp(re(o).source, "gi"))) {
        const end = k.index + k[0].length;
        if (end <= m.index && end > from) { const cut = text.slice(end, m.index).search(/[,.;\n](?!.*[,.;\n])/s); from = cut < 0 ? m.index : end + cut + 1; }
        if (k.index >= m.index + m[0].length && k.index < to) { const s = text.slice(m.index, k.index), cut = Math.max(s.lastIndexOf(","), s.lastIndexOf("\n"), s.lastIndexOf(";"), s.lastIndexOf(". ")); to = cut > m[0].length ? m.index + cut : k.index; }
      }
    }
    return text.slice(from, to);
  }
  root.Check = { get, base, around, mountSaved, fill, find, show, names, saved, store, toggle, esc, id, area, tel, lines, ym };
})(window);
