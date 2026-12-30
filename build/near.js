// AI가 말한 병원과 요양원이 전국 시군구에서 얼마나 가까운지 계산할 자료를 만든다. 사용법: node build/near.js <data 폴더> build/near.json
const fs = require("fs"), M = require("../site/match.js"), C = require("../site/clue.js");
const [, , D, OUT] = process.argv, R = `${__dirname}/../site/r`, KM = 30;
const K = Math.cos(36.2 * Math.PI / 180), km = (a, b) => Math.hypot((a[0] - b[0]) * 111.3 * K, (a[1] - b[1]) * 111.3);
const mid = (l) => { l = l.slice().sort((a, b) => a - b); return l[l.length >> 1]; };
const center = (l) => [mid(l.map((p) => p[0])), mid(l.map((p) => p[1]))].map((v) => +v.toFixed(4));
const cache = {}, load = async (i) => (cache[i] ??= fs.existsSync(`${R}/${i}.json`) ? JSON.parse(fs.readFileSync(`${R}/${i}.json`)) : []);
(async () => {
  // 1. 시군구의 가운데: 그곳에 있는 의료기관 좌표의 중앙값
  const at = {}, sido = {};
  for (const f of fs.readdirSync(R)) if (/^\d+\.json$/.test(f)) for (const [, h] of await load(+f.slice(0, -5))) {
    if (h[0] !== "h" || !h[10] || !h[10].length) continue;
    const g = C.region(h), k = [g.sido, [g.si, g.gu].filter(Boolean).join(" ")].join("|");
    (at[k] ??= []).push(h[10]); (sido[g.sido] ??= []).push(h[10]);
  }
  const gu = Object.entries(at).filter(([, l]) => l.length >= 5).map(([k, l]) => [...k.split("|"), ...center(l)]);
  gu.sort((a, b) => C.SHORT.indexOf(a[0]) - C.SHORT.indexOf(b[0]) || (a[1] < b[1] ? -1 : 1));
  for (const k in sido) sido[k] = center(sido[k]);
  // 2. 답마다 이름을 정부 자료에서 찾는다. 이름이 같은 곳이 여럿이면 모두 후보로 둔다
  const cats = JSON.parse(fs.readFileSync(`${D}/questions.json`)).categories.filter((c) => c.key.startsWith("services-health") || c.key === "services-care-senior");
  const places = [], idx = {}, qs = [], weeks = new Set(), models = [], answers = [];
  let all = 0, unnamed = 0, mixed = 0;
  const pts = (l) => l.map((h) => (h[10] && h[10].length ? h[10] : sido[C.region(h).sido])).filter(Boolean);
  for (const c of cats) for (const s of c.questions) {
    const f = `${D}/weeks/${s}.json`; if (!fs.existsSync(f)) continue;
    const W = JSON.parse(fs.readFileSync(f)).weeks, q = qs.push([s, W[0].text, c.name]) - 1;
    for (const w of W) { weeks.add(w.week); for (const a of w.answers) {
      all++;
      const model = w.models[a.m]; if (!models.includes(model)) models.push(model);
      const p = new Set(); let lost = 0;
      for (const [slug, n] of a.n) {
        if (!M.isPlace(n)) continue;
        if (!(n in idx)) { const r = await M.find(n, load); idx[n] = r.how === "none" ? -1 : places.push({ n: n.replace(/\s*\([^)]*\)/g, ""), s: slug, l: pts(r.pool), ...(r.pool.length === 1 ? { r: r.pool[0] } : {}) }) - 1; }
        idx[n] < 0 ? lost++ : p.add(idx[n]);
      }
      if (!p.size) { unnamed++; continue; }
      if (lost) mixed++;
      answers.push([q, w.week, models.indexOf(model), [...p]]);
    } }
  }
  const wk = [...weeks].sort(); answers.forEach((a) => (a[1] = wk.indexOf(a[1])));
  // 3. 시군구마다 센다. 화면(site/near.js)도 같은 방법으로 센다
  const count = gu.map((g) => answers.filter((a) => a[3].some((i) => places[i].l.some((x) => km(x, g.slice(2)) <= KM))).length);
  fs.writeFileSync(OUT, JSON.stringify({ km: KM, all, unnamed, mixed, weeks: wk, models, qs, gu, places, answers, count }));
  const T = answers.length, half = count.filter((n) => n < T / 2).length, few = count.filter((n) => n < T / 10).length;
  console.log({ 답: all, 이름을_찾은_답: T, 찾지_못한_이름이_섞인_답: mixed, 이름: places.length, 한_곳인_이름: places.filter((p) => p.r).length, 시군구: gu.length, 절반이_안_되는_시군구: half, 열에_하나가_안_되는_시군구: few });
  for (const [a, b] of [["강원", "강릉시"], ["서울", "강남구"], ["부산", "해운대구"], ["대구", "중구"], ["제주", "제주시"], ["세종", ""]]) { const i = gu.findIndex((g) => g[0] === a && g[1] === b); console.log(a, b, count[i]); }
})();
