/* 추천받은 이름을 정부 자료에서 찾아 보여 준다. 붙여 넣은 글은 서버로 보내지 않는다. */
((root) => {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const base = document.currentScript.src.replace(/check\.js.*$/, "");
  const cache = {};
  const load = (i) => (cache[i] = cache[i] || fetch(`${base}r/${i}.json`, { signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined })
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
    if (r[5]) l.push(["문 연 때", ym(r[5])]);
    l.push(["전문의", r[7].length ? r[7].map(([k, n]) => `${k} ${n}명`).join(", ") : "자료에 적힌 전문의가 없습니다"]);
    if (r[8].length) l.push(["전문병원 지정", r[8].join(", ")]);
    if (r[9].length) l.push(["이때도 진료", r[9].join(", ")]);
    return l;
  }
  const saved = () => { try { return JSON.parse(localStorage.getItem("saved") || "[]"); } catch { return []; } };
  const store = (l) => { try { localStorage.setItem("saved", JSON.stringify(l)); return true; } catch { return false; } };
  function facts(r) {
    const on = saved().some((s) => id(s.r) === id(r)), t = tel(r);
    return `<p class="addr">${esc(r[3])}</p><dl>${lines(r).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
<div class="acts">${t ? `<a class="call" href="tel:${esc(t.replace(/[^\d]/g, ""))}">${esc(t)} 전화하기</a>` : ""}<a href="https://map.naver.com/p/search/${encodeURIComponent(r[0] === "l" ? `${area(r)} ${r[1]}` : `${r[3].split(",")[0]} ${r[1]}`)}" rel="noopener">지도에서 보기</a>${r[0] === "l" ? '<a href="https://www.longtermcare.or.kr/" rel="noopener">노인장기요양보험에서 전화번호 찾기</a>' : ""}<button type="button" class="alt keep" aria-pressed="${on}">${on ? "저장했습니다" : "내 목록에 저장하기"}</button></div>`;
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
    const show = (r) => { const d = box.querySelector(".one"); d.innerHTML = facts(r); d.querySelector(".keep").onclick = () => { toggle(name, r); d.querySelector(".keep").textContent = saved().some((s) => id(s.r) === id(r)) ? "저장했습니다" : "내 목록에 저장하기"; document.dispatchEvent(new Event("saved")); }; };
    const other = f.how === "near" || root.Match.key(f.hit[0][1]) !== root.Match.key(name);
    if (f.hit.length === 1) {
      box.innerHTML = `<p class="state">${other ? `정부 자료에는 <b>${esc(f.hit[0][1])}</b>${/[가-힣]$/.test(f.hit[0][1]) && (f.hit[0][1].charCodeAt(f.hit[0][1].length - 1) - 0xac00) % 28 ? "으로" : "로"} 올라 있습니다.` : "정부 자료에 있는 곳입니다."}</p><div class="one"></div>`;
      show(f.hit[0]);
    } else {
      const g = {};
      f.hit.slice().sort((a, b) => a[3].localeCompare(b[3], "ko")).forEach((r) => (g[r[3].split(" ")[0]] = g[r[3].split(" ")[0]] || []).push(r));
      const flat = Object.values(g).flat();
      box.innerHTML = `<p class="state many">같은 이름이 전국에 <b>${f.hit.length}곳</b> 있습니다. AI가 말한 곳이 어디인지 골라 보세요.</p><label class="fine">지역과 주소<select><option value="">고르기</option>${Object.entries(g).map(([k, v]) => `<optgroup label="${esc(k)}">${v.map((r) => `<option value="${flat.indexOf(r)}">${esc(r[3])}</option>`).join("")}</optgroup>`).join("")}</select></label><div class="one"></div>`;
      box.querySelector("select").onchange = (e) => (e.target.value === "" ? (box.querySelector(".one").innerHTML = "") : show(flat[+e.target.value]));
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
  root.Check = { fill, names, saved, store, toggle, esc, id, area, tel, lines, ym };
})(window);
