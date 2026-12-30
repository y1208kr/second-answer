/* AI의 답에서 지역, 도로명 주소, 전화번호를 읽어 같은 이름의 후보를 좁힌다. 브라우저와 build/clue.test.js가 함께 쓴다. */
((root) => {
  const SIDO = { 서울특별시: "서울", 부산광역시: "부산", 대구광역시: "대구", 인천광역시: "인천", 광주광역시: "광주", 대전광역시: "대전", 울산광역시: "울산", 세종특별자치시: "세종", 경기도: "경기", 강원특별자치도: "강원", 강원도: "강원", 충청북도: "충북", 충청남도: "충남", 전북특별자치도: "전북", 전라북도: "전북", 전라남도: "전남", 경상북도: "경북", 경상남도: "경남", 제주특별자치도: "제주", 제주도: "제주" };
  const SHORT = [...new Set(Object.values(SIDO))];
  const NOT = "(?![가-힣]*(?:치과|안과|의원|병원|외과|내과|학과|대학|대입구|요양원))"; // 다른 병원 이름에 든 지역 이름은 단서가 아니다
  const roadRe = /((?:\d*[가-힣]+\d*[가-힣]*|\d{3})(?:대로|로|길)(?:\s?\d+(?:번가길|번길|길))?)\s?(?:지하\s?)?(\d+(?:-\d+)?)(?!\d|\s?(?:번길|번가길|길|년|월|일|층|호|분|시|명|개|곳|만|원|%))/g;
  // 흔한 낱말과 글자가 같은 지역 이름은 바로 뒤에 병원이나 지역을 뜻하는 말이 올 때만 지역으로 읽는다
  const WORDS = /^(상주|영양|고령|연수|수영|사상|장수|기장|공주|동작|인제|고성|보은|예산|영광|진도|유성|보성)$/;
  const roads = (s) => [...s.matchAll(roadRe)].map((m) => `${m[1].replace(/\s/g, "")} ${m[2].replace(/-0$/, "")}`);
  const digits = (s) => s.replace(/\D/g, "");
  function region(r) {
    const w = r[3].split(" ");
    const g = w.slice(1, 3).filter((x) => /[시군구]$/.test(x));
    // 2026년 9월 의료기관 자료는 광주와 전남을 "전남광주통합특별시"로 적는다. 사람들이 부르는 대로 구는 광주, 시와 군은 전남으로 나눈다
    const sido = /^전남광주/.test(w[0]) ? (/구$/.test(w[1]) ? "광주" : "전남") : SIDO[w[0]] || w[0].slice(0, 2);
    return { sido, si: g.find((x) => /[시군]$/.test(x)) || "", gu: g.find((x) => /구$/.test(x)) || "", dong: r[11] || "", road: roads(r[3])[0] || "", tel: digits(r[4] || "") };
  }
  // 병원 이름을 지운다. 이름에 든 "서울" 같은 말을 지역으로 읽지 않기 위해서다
  function strip(text, names) {
    for (const n of names) {
      const k = n.replace(/\([^)]*\)/g, "").replace(/[^0-9A-Za-z가-힣]/g, "");
      for (const x of new Set([k, k.replace(/(치과|안과|외과|내과|학과|인과|아과|후과)의원$/, "$1")])) if (x.length > 1) text = text.replace(new RegExp([...x].join("\\s*"), "gi"), " ");
    }
    return text;
  }
  function read(text, names, vocab) {
    const said = strip(text, names), joint = /전남\s?광주\s?(통합)?\s?(특별)?시|광주\s?전남\s?통합\s?(특별)?시/, t = said.replace(new RegExp(joint, "g"), " "), has = (re) => new RegExp(re).test(t);
    const c = { sido: new Set(), si: new Set(), gu: new Set(), dong: new Set(), roads: roads(t), tels: [], gj: false };
    if (joint.test(said)) c.sido.add("광주").add("전남");
    for (const [f, s] of Object.entries(SIDO)) if (t.includes(f)) c.sido.add(s);
    for (const s of SHORT) if (has(`(?<![가-힣])${s}${s === "광주" ? "(?!시)" : s === "세종" ? "(?!대로|로)" : ""}${NOT}`)) c.sido.add(s);
    const put = (g) => (/구$/.test(g) ? c.gu : c.si).add(g);
    for (const g of vocab) if (has(`(?<![가-힣])${g}(?![가-힣]*(?:보건소|청))`)) put(g);
    // "광주시"는 광주광역시를 부르는 말로도 쓰므로 경기도가 함께 적혀 있을 때만 경기도 광주시로 읽는다
    if (/경기(도)?\s?광주(?!광역)/.test(t)) { c.sido.delete("광주"); c.si.add("광주시"); }
    else if (c.si.has("광주시") && !c.sido.has("경기")) { c.si.delete("광주시"); c.gj = !c.sido.size; }
    // "강남점", "분당 쪽"처럼 줄여 적은 지역. 정식 이름이 하나도 없을 때만 본다
    if (!c.si.size && !c.gu.size) for (const g of vocab) {
      const s = g.slice(0, -1);
      if (WORDS.test(s)) { if (has(`(?<![가-힣])${s}(?:점|역|지점|본점|\\s?(?:치과|안과|요양원|병원|의원|정형외과|한의원|지역|시내|근처)(?![가-힣]))`)) put(g); continue; }
      if (s.length > 1 && !SHORT.includes(s) && has(`(?<![가-힣])${s}(?:점|역|동|지점|본점|에|의|쪽|\\s|,|\\.|\\)|$)${NOT}`)) put(g);
    }
    for (const m of t.matchAll(/(?<![가-힣])([가-힣]{1,5}\d{0,2}(?:동|읍|면))(?=[\s,.)에의]|$)/g)) c.dong.add(m[1]);
    for (const m of t.matchAll(/(?<!\d)(0\d{1,2}[-)\s.]{0,2}\d{3,4}[-\s.]?\d{4}|1[568]\d{2}-\d{4})(?!\d)/g)) c.tels.push(digits(m[1]));
    return c;
  }
  /* 단서를 넓은 것부터 차례로 대어 본다. steps는 화면에서 불이 꺼지는 순서다.
     end: exact 주소가 맞음, tel 전화번호만 맞음, wrong 말한 주소에 그 이름이 없음, away 말한 지역에 그 이름이 없음, one 지역으로 한 곳 남음, some 여러 곳 남음, blind 단서 없음 */
  function narrow(list, c) {
    const R = list.map(region), steps = [];
    let left = list.map((_, i) => i), away = "";
    const step = (label, ok) => {
      if (away) return;
      const n = left.filter((i) => ok(R[i]));
      if (!n.length) { away = steps.length && c.sido.size === 1 && !label.startsWith([...c.sido][0]) ? `${[...c.sido][0]} ${label}` : label; return; }
      if (n.length < left.length) steps.push({ label, left: n });
      left = n;
    };
    const hitRoad = list.map((_, i) => i).filter((i) => R[i].road && c.roads.includes(R[i].road) && (!c.sido.size || c.sido.has(R[i].sido)) && (!c.si.size || !R[i].si || c.si.has(R[i].si)) && (!c.gu.size || !R[i].gu || c.gu.has(R[i].gu)));
    const hitTel = list.map((_, i) => i).filter((i) => R[i].tel && c.tels.includes(R[i].tel));
    if (c.gj) step("광주시", (r) => r.sido === "광주" || r.si === "광주시");
    if (c.sido.size) step([...c.sido].join(", "), (r) => c.sido.has(r.sido));
    const inside = (r) => (r.si && r.gu ? (c.si.has(r.si) || !c.si.size) && (c.gu.has(r.gu) || !c.gu.size) : c.si.has(r.si) || c.gu.has(r.gu));
    if (c.si.size || c.gu.size) step([...c.si, ...c.gu].join(" "), inside);
    const out = { steps, away, road: c.roads[0] || "", telSaid: c.tels.length > 0, telOk: false };
    if (hitRoad.length) {
      if (hitRoad.length < left.length) steps.push({ label: c.roads.find((x) => hitRoad.some((i) => R[i].road === x)), left: hitRoad });
      const both = hitRoad.filter((i) => hitTel.includes(i));
      return { ...out, away: "", end: hitRoad.length === 1 || both.length === 1 ? "exact" : "some", left: both.length === 1 ? both : hitRoad, telOk: both.length > 0 };
    }
    if (hitTel.length) {
      steps.push({ label: "전화번호", left: hitTel });
      return { ...out, end: hitTel.length === 1 ? "tel" : "some", left: hitTel, telOk: true };
    }
    if (away) return { ...out, end: "away", left };
    if (c.roads.length) return { ...out, end: "wrong", left };
    const d = left.filter((i) => c.dong.has(R[i].dong));
    if (d.length && d.length < left.length) { left = d; steps.push({ label: [...new Set(d.map((i) => R[i].dong))].join(", "), left }); }
    if (!c.gj && !c.sido.size && !c.si.size && !c.gu.size && !d.length) return { ...out, end: "blind", left };
    return { ...out, end: left.length === 1 ? "one" : "some", left };
  }
  const api = { read, narrow, region, roads, SHORT };
  if (typeof module !== "undefined") module.exports = api; else root.Clue = api;
})(typeof window === "undefined" ? globalThis : window);
