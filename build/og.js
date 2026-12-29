// 공유용 그림을 만든다. 사용법: node build/og.js stats.json docs/og
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const [stats, out] = [JSON.parse(fs.readFileSync(process.argv[2])), process.argv[3]];
const site = path.resolve(__dirname, "../site"), shell = path.join(site, ".og.html");
const S = ["M3 4H21", "M12 4V20", "M12 11H19", "M6 10V20", "M2 20H22"];
const marks = (n) => { let h = ""; for (let i = 0; i < n; i += 5) h += `<svg viewBox="0 0 24 24">${S.slice(0, Math.min(5, n - i)).map((d) => `<path d="${d}"/>`).join("")}</svg>`; return h; };
const css = `body{margin:0;width:1200px;height:630px;background:#e8ede8;color:#161b22;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;word-break:keep-all}
b{font:700 34px Hahmlet}h1{font:700 76px/1.3 Hahmlet;letter-spacing:-.03em;margin:0;text-wrap:balance}
.m{display:flex;gap:22px;color:#c8321a;min-height:92px}svg{width:92px;height:92px}path{fill:none;stroke:currentColor;stroke-width:2.8;stroke-linecap:square}
.r{display:flex;justify-content:space-between;align-items:end}i{font:500 25px "IBM Plex Sans KR";font-style:normal;color:#59626b}`;
(async () => {
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(shell, `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="fonts/fonts.css"><style>${css}</style><body><b>두 번째 대답</b><h1></h1><div class="r"><div class="m"></div><i>출처 GenRank.com</i></div>`);
  const b = await chromium.launch(), g = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await g.goto("file://" + shell);
  for (const [key, title, n] of stats.og) {
    await g.evaluate(async ([t, m]) => { document.querySelector("h1").textContent = t; document.querySelector(".m").innerHTML = m; document.body.offsetHeight; await document.fonts.ready; }, [title, marks(n)]);
    await g.screenshot({ path: `${out}/${key}.jpg`, type: "jpeg", quality: 82 });
  }
  await b.close(); fs.unlinkSync(shell);
  console.log(stats.og.length, "장");
})();
