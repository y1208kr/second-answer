// AI가 말한 병원과 요양기관 이름을 정부 자료와 맞춘다. 사용법: node build/stats.js <data 폴더> build/match.json
const fs = require("fs"), M = require("../site/match.js");
const [, , D, OUT] = process.argv;
const R = `${__dirname}/../site/r`, cache = {};
const load = async (i) => (cache[i] ??= fs.existsSync(`${R}/${i}.json`) ? JSON.parse(fs.readFileSync(`${R}/${i}.json`)) : []);
(async () => {
  const cats = JSON.parse(fs.readFileSync(`${D}/questions.json`)).categories.filter((c) => c.key.startsWith("services-health") || c.key === "services-care-senior");
  const out = { categories: {}, names: {} };
  for (const c of cats) {
    const cnt = new Map();
    for (const s of c.questions) {
      const f = `${D}/weeks/${s}.json`; if (!fs.existsSync(f)) continue;
      for (const w of JSON.parse(fs.readFileSync(f)).weeks) for (const a of w.answers) for (const n of new Set(a.n.map((x) => x[1]))) cnt.set(n, (cnt.get(n) || 0) + 1);
    }
    const o = { name: c.name, place: 0, same: 0, near: 0, none: 0, many: 0, rows: [] };
    for (const [n, k] of cnt) {
      if (!M.isPlace(n)) continue;
      o.place++;
      const r = await M.find(n, load);
      o[r.how]++;
      if (r.how === "same" && r.hit.length > 1) o.many++;
      o.rows.push([n, k, r.how, r.hit.length]);
      out.names[n] = { how: r.how, n: r.hit.length, hit: r.hit.slice(0, 3) };
    }
    out.categories[c.key] = o;
  }
  fs.writeFileSync(OUT, JSON.stringify(out));
  const n = Object.values(out.names), same = n.filter((x) => x.how === "same");
  console.log({ names: n.length, found: n.filter((x) => x.how !== "none").length, same: same.length, many: same.filter((x) => x.n > 1).length });
})();
