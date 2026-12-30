// 단서 읽기를 시험한다. 사용법: node build/clue.test.js
const fs = require("fs"), M = require("../site/match.js"), C = require("../site/clue.js");
const R = `${__dirname}/../site/r`, load = async (i) => (fs.existsSync(`${R}/${i}.json`) ? JSON.parse(fs.readFileSync(`${R}/${i}.json`)) : []);
const V = JSON.parse(fs.readFileSync(`${R}/map.json`)).gu;
let bad = 0;
const is = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log("틀림", what, got, "기대", want); } };
(async () => {
  const L = async (n) => (await M.find(n, load)).hit;
  const run = async (name, text) => { const l = await L(name), r = C.narrow(l, C.read(text, [name, ...new Set(l.map((x) => x[1]))], V)); return { ...r, l, at: r.left.map((i) => l[i]) }; };
  // 1. 같은 이름이 많은 곳마다 모든 후보의 진짜 주소와 전화번호를 넣으면 바로 그 후보가 남아야 한다
  let n = 0, ok = 0, tn = 0, tok = 0, wrong = [];
  for (const name of ["우리치과의원", "이사랑치과의원", "스마일치과의원", "서울정형외과의원", "성모안과의원", "연세치과의원", "블리비의원", "굿모닝치과의원"]) {
    const l = await L(name);
    for (const x of l) {
      const r = await run(name, `${name}은 ${x[3]}에 있습니다. 전화번호는 ${x[4]}입니다.`);
      n++; if (r.left.length === 1 && r.at[0] === r.l.find((y) => y[3] === x[3] && y[4] === x[4]) && r.end === "exact") ok++; else wrong.push([name, x[3], r.end, r.left.length]);
      if (/^\d/.test(x[4])) { const q = await run(name, `전화번호는 ${x[4]}입니다.`); tn++; if (q.at.some((y) => y[4] === x[4])) tok++; }
    }
  }
  console.log(`주소 ${ok}/${n}, 전화번호 ${tok}/${tn}`, wrong.slice(0, 12));
  // 2. 문장 단서
  const end = async (n, t) => { const r = await run(n, t); return [r.end, r.left.length > 1 ? "여럿" : r.left.length]; };
  is("단서 없음", (await end("우리치과의원", "친절하고 후기가 좋은 곳입니다."))[0], "blind");
  is("이름 속 서울", (await end("서울정형외과의원", "서울정형외과의원은 평이 좋습니다."))[0], "blind");
  is("다른 병원 이름 속 지역", (await end("우리치과의원", "서울대학교치과병원 출신 원장이 진료합니다."))[0], "blind");
  is("세종대로는 세종시가 아니다", C.read("서울 중구 세종대로 110", [], V).sido.has("세종"), false);
  is("광주시와 광주광역시", [...C.read("경기도 광주시 경안동", [], V).sido], ["경기"]);
  is("부산은 해운대구와 대구를 헷갈리지 않는다", [...C.read("부산 해운대구 좌동", [], V).sido], ["부산"]);
  is("없는 주소", (await end("우리치과의원", "서울특별시 강남구 테헤란로 99999에 있습니다."))[0] !== "exact", true);
  is("그 지역에 없음", (await end("우리치과의원", "경상북도 울릉군에 있습니다."))[0], "away");
  is("시도 없이 군만", (await end("우리치과의원", "울릉군에 있습니다."))[0], "away");
  // 의료기관 자료에는 광주와 전남이 "전남광주통합특별시"로 적혀 있다
  const kj = async (t) => { const r = await run("우리치과의원", t); return [r.end !== "away" && r.at.length > 0, r.at.every((x) => /^전남광주\S* \S+구 /.test(x[3]))]; };
  is("광주는 통합 이름의 구로 찾는다", await kj("광주에 있습니다."), [true, true]);
  is("광주광역시도 같다", await kj("광주광역시에 있습니다."), [true, true]);
  is("통합 이름 그대로", [...C.read("전남광주통합특별시 북구 설죽로 1", [], V).sido].sort(), ["광주", "전남"]);
  is("요양원의 광주광역시", C.region(["l", "가", "", "광주광역시 북구", ""]).sido, "광주");
  is("띄어 쓴 도로명", C.roads("논현로 105길 48"), C.roads("논현로105길 48"));
  is("번지 뒤의 0은 무시한다", C.roads("방동길 38-0, 강릉아산병원"), C.roads("방동길 38"));
  is("번길", C.roads("중앙로 12번길 3-4, 2층"), ["중앙로12번길 3-4"]);
  is("진료 시간은 주소가 아니다", C.roads("월요일부터 6일, 약 10분 거리로 5분"), []);
  // 같은 도로명과 번호가 다른 시에도 있을 때, 말한 시가 다르면 맞다고 하지 않는다
  const other = async (name) => { const l = await L(name); let k = 0, no = 0; for (const x of l) { const g = C.region(x); if (!g.si || !g.road) continue; const y = l.find((z) => C.region(z).si && C.region(z).si !== g.si); if (!y) continue; k++; const r = await run(name, `${name}은 ${C.region(y).si} ${g.road}에 있습니다.`); if (r.end === "exact" && r.at[0] === x) no++; } return [k > 0, no]; };
  is("다른 시의 주소", await other("자연과한의원"), [true, 0]);
  is("다른 시의 주소, 우리치과의원", await other("우리치과의원"), [true, 0]);
  for (const s of ["간호사 상주, 영양 관리와 재활을 잘합니다.", "고령 환자도 편하게 진료합니다.", "해외 연수 경험이 많은 원장입니다.", "공주 대접을 받습니다."]) { const c = C.read(s, [], V); is(s, [...c.si, ...c.gu], []); }
  is("상주시라고 적으면 지역이다", [...C.read("상주시에 있습니다.", [], V).si], ["상주시"]);
  is("영양 치과", [...C.read("영양 치과 추천 5곳", [], V).si], ["영양군"]);
  is("경기 광주", [[...C.read("경기 광주에 있습니다.", [], V).sido], [...C.read("경기 광주에 있습니다.", [], V).si]], [["경기"], ["광주시"]]);
  { const r = await run("우리치과의원", "광주시에 있습니다."); is("광주시는 두 곳을 모두 남긴다", [r.at.some((x) => C.region(x).sido === "광주"), r.at.every((x) => C.region(x).sido === "광주" || C.region(x).si === "광주시")], [true, true]); }
  is("줄여 적은 지역", [...C.read("강남점입니다", [], V).gu], ["강남구"]);
  console.log(bad ? `${bad}개 틀림` : "문장 시험 통과");
  process.exit(bad || ok < n * 0.97 ? 1 : 0);
})();
