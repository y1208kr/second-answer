// AI가 답을 낼 때 읽은 페이지의 제목에서 지역을 읽어, 이름이 같은 곳 가운데 어디인지 좁힌다. 사용법: node build/source.js <data 폴더> build/source.json
const fs = require("fs"), M = require("../site/match.js"), C = require("../site/clue.js");
const [, , D, OUT] = process.argv;
const R = `${__dirname}/../site/r`, cache = {};
const load = async (i) => (cache[i] ??= fs.existsSync(`${R}/${i}.json`) ? JSON.parse(fs.readFileSync(`${R}/${i}.json`)) : []);
const GU = JSON.parse(fs.readFileSync(`${R}/map.json`)).gu;
// 한 지역의 여러 곳을 소개하는 글만 본다. 병원 한 곳의 홈페이지는 그 병원의 지역일 뿐이라 뺀다
const LIST = /추천|TOP|BEST|\d+\s?곳/i;
const where = (t) => { const c = C.read(t, [], GU); return LIST.test(t) && c.sido.size < 2 && (c.si.size || c.gu.size || c.sido.size) ? c : null; };
const near = (c) => c.si.size + c.gu.size > 0; // 시군구까지 적힌 글만 한 곳을 좁히는 데 쓴다. "서울"만 적힌 글로는 단정하기 어렵다
const OK = JSON.parse(fs.readFileSync(`${__dirname}/confirmed.json`));
const bare = (n) => n.replace(/\s*\([^)]*\)/g, "");
const seen = (l, n, u) => l.some(([x, y]) => x === bare(n) && u.includes(y));
const label = (c) => [...c.sido, ...c.si, ...c.gu].join(" ");
(async () => {
  const cats = JSON.parse(fs.readFileSync(`${D}/questions.json`)).categories.filter((c) => c.key.startsWith("services-health") || c.key === "services-care-senior");
  const titled = new Set(), pool = {}, out = { answers: 0, cited: 0, local: 0, missed: 0, asked: 0, byModel: {}, blind: [], log: [], names: {} };
  for (const c of cats) for (const s of c.questions) {
    const f = `${D}/weeks/${s}.json`; if (!fs.existsSync(f)) continue;
    for (const w of JSON.parse(fs.readFileSync(f)).weeks) { const c0 = C.read(w.text, [], GU); if (c0.sido.size || c0.si.size || c0.gu.size) out.asked++; for (const a of w.answers) {
      const model = w.models[a.m], b = (out.byModel[model] ??= [0, 0]);
      out.answers++; b[0]++;
      if (a.c.length) out.cited++;
      if (a.c.some(([, t]) => /[가-힣]/.test(t))) titled.add(model);
      const pages = a.c.map(([u, t]) => [t, u, where(t)]).filter((x) => x[2]);
      if (!pages.length) continue;
      out.local++; b[1]++;
      const found = [];
      for (const [, n] of a.n) {
        if (!M.isPlace(n)) continue;
        const r = (pool[n] ??= await M.find(n, load));
        if (r.how !== "same" || r.hit.length < 2) continue;
        const all = r.pool, hits = new Map();
        for (const p of pages) { if (!near(p[2])) continue; const x = C.narrow(all, p[2]); if (x.end === "one") hits.set(x.left[0], p); }
        if (hits.size !== 1) continue; // 두 지역에 모두 있으면 어느 쪽인지 알 수 없다
        const [i, p] = [...hits][0];
        if (seen(OK.no, n, p[1])) { out.missed++; continue; } // 열어 보니 그 이름이 없던 페이지
        const e = { ok: seen(OK.yes, n, p[1]) ? OK.day : "", week: w.week, q: s, text: w.text, model, title: p[0], url: p[1], region: label(p[2]), n: all.length, at: i, addr: all[i][3] };
        (out.names[n] ??= []).push(e); found.push(n);
      }
      out.log.push({ week: w.week, q: s, text: w.text, model, pages: pages.map((p) => [p[0], p[1], label(p[2])]), found });
    } }
  }
  // 참고한 페이지의 제목이 하나도 없는 AI는 이 방법으로 셀 수 없으므로 뺀다
  for (const m of Object.keys(out.byModel)) if (!titled.has(m)) { out.blind.push(m); out.answers -= out.byModel[m][0]; delete out.byModel[m]; }
  out.log.sort((a, b) => (a.week < b.week ? 1 : a.week > b.week ? -1 : 0));
  fs.writeFileSync(OUT, JSON.stringify(out, null, 0));
  console.log({ answers: out.answers, cited: out.cited, local: out.local, byModel: out.byModel, blind: out.blind, names: Object.keys(out.names).length, missed: out.missed, 지역을_물은_질문: out.asked, latest: Object.entries(out.names).flatMap(([n, l]) => l.map((e) => [e.week, n, e.n, e.region, e.ok])).sort().reverse() });
  if (process.env.SHOW) { for (const [n, l] of Object.entries(out.names)) for (const e of l) console.log(n, e.n, e.week, e.model, "|", e.text, "|", e.title.slice(0, 50), "|", e.region, "|", e.addr); console.log(out.log.slice(0, 60).map((l) => l.pages.map((p) => p[2] + " <- " + p[0].slice(0, 60)).join(" ;; ")).join("\n")); }
})();
