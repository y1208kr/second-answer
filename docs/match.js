/* AI가 말한 이름을 정부 자료의 이름과 맞춘다. 브라우저와 build/stats.js가 함께 쓴다. */
((root) => {
  const SHARDS = 400;
  const key = (n) => n.toLowerCase().replace(/\([^)]*\)/g, "").replace(/[^0-9a-z가-힣ㄱ-ㅎ]/g, "");
  const shard = (k) => (k.charCodeAt(0) * 31 + k.charCodeAt(1)) % SHARDS;
  // 병원이나 요양기관 이름처럼 보이는가
  const isPlace = (n) => /(병원|의원|치과|안과|요양원|한방|외과|내과|의학과|산부인과|소아과|이비인후과|피부과|비뇨|의료원|요양센터|실버|너싱홈|케어센터)/.test(n) && !/(한국치과임플란트|네트워크|학회|협회|공단|평가원|계열|그룹|찾기|서비스|사이트|정보)/.test(n);
  // 같은 곳을 가리키는 정식 표기 후보. 앞에 있을수록 원래 이름에 가깝다
  function forms(name) {
    const full = [], out = [];
    const add = (l, s) => { const k = key(s); if (k.length > 2 && !l.includes(k)) l.push(k); };
    const uni = (s) => s.replace(/([가-힣]{2,})대\s*(안암|구로|안산|강남성심|동탄)?\s*(치과)?병원/, (m, a, b, c) => (/(학교|이|서울)$/.test(a) ? m : `${a}대학교${b || ""}${c || ""}병원`)).replace("대학교 치과대학병원", "대학교 치과대학 치과병원");
    const tail = (l, s) => {
      add(l, s); add(l, uni(s));
      if (/(치과|안과|외과|내과|의학과|부인과|소아과|이비인후과|피부과|비뇨의학과|비뇨기과)$/.test(s.trim())) { add(l, `${s}의원`); add(l, `${s}병원`); }
      if (/의원$/.test(s.trim())) add(l, s.replace(/의원$/, ""));
    };
    const s = name.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
    tail(full, s);
    const w = s.split(" ");
    if (w.length > 1) {
      // 지점이나 센터 이름을 떼거나, 앞의 지역 이름을 뗀다
      const cut = w.findIndex((x) => /(병원|의원|치과|안과|요양원|의료원)$/.test(x));
      if (cut >= 0 && cut < w.length - 1) tail(out, w.slice(0, cut + 1).join(" "));
      if (/^(서울|부산|대구|인천|광주|대전|울산|세종|강남|서초|잠실|분당|일산|수원|신촌|신사|아산)$/.test(w[0]) && cut !== 0) tail(out, w.slice(1, cut > 0 ? cut + 1 : undefined).join(" "));
    }
    const glued = s.match(/^(서울|부산|대구|인천|광주|대전|강남|강서|강동|목동|부평|청담|신촌|잠실|분당|일산|수원|동탄)([가-힣]{4,})$/);
    if (glued) tail(out, glued[2]);
    return { full, near: out.filter((k) => !full.includes(k)) };
  }
  const PLACE = /(서울|부산|대구|인천|광주|대전|울산|세종|제주|수원|용인|성남|분당|일산|고양|부천|안양|안산|화성|동탄|평택|의정부|남양주|하남|김포|파주|광명|천안|청주|전주|창원|포항|구미|춘천|원주|강릉|[가-힣]{1,3}구(?![가-힣])|강남|강북|강서|강동|송파|서초|노원|마포|영등포|관악|성북|종로|중랑|은평|목동|잠실|부평|해운대)/g;
  // 이름에 지역이 함께 적혀 있으면 그 지역에 있는 곳만 남긴다
  function narrow(name, hit) {
    if (hit.length < 2) return hit;
    for (const w of name.match(PLACE) || []) {
      const l = hit.filter((r) => (w === "광주" ? /광주\S* \S+구( |$)/.test(r[3]) : r[3].includes(w)) && !r[1].includes(w));
      if (l.length) hit = l;
    }
    return hit;
  }
  // load(번호)는 조각 파일의 내용을 돌려준다
  async function find(name, load) {
    const { full, near } = forms(name);
    for (const [how, ks] of [["same", full], ["near", near]]) {
      for (const k of ks) {
        const rows = (await load(shard(k))) || [];
        const seen = new Set();
        const hit = rows.filter((r) => r[0] === k).map((r) => r[1]).filter((r) => { const id = r[1] + r[3] + r[4]; return !seen.has(id) && seen.add(id); });
        if (hit.length) return { how, hit: narrow(name, hit), pool: hit };
      }
    }
    return { how: "none", hit: [] };
  }
  const api = { key, shard, forms, find, isPlace };
  if (typeof module !== "undefined") module.exports = api; else root.Match = api;
})(typeof window === "undefined" ? globalThis : window);
