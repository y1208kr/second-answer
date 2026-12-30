#!/usr/bin/env python3
"""공공데이터를 앱이 읽을 조각 파일로 줄인다.

사용법: python3 build/registry.py <원본 폴더>
원본 폴더: hira/1.csv, hira/4.csv, hira/5.csv, hira/11.csv (건강보험심사평가원_전국 병의원 및 약국 현황)
          ltc.csv (국민건강보험공단_장기요양기관 평가 결과)
결과: site/r/<번호>.json, site/r/map.json, site/r/dots.bin, site/r/meta.json
"""
import csv, json, os, re, shutil, sys
from array import array
from collections import Counter, defaultdict

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../site/r")
SHARDS = 400
rd = lambda n: csv.DictReader(open(f"{SRC}/{n}.csv", encoding="cp949", errors="replace"))


def key(n):  # site/match.js의 key와 같다
    n = re.sub(r"\([^)]*\)", "", n.lower())
    return re.sub(r"[^0-9a-z가-힣ㄱ-ㅎ]", "", n)


MARK = re.compile(r"의료재단|재단|법인|조합|공단|학원|대학교|의과대학|부속|특별시|광역시|특별자치도|[충전경][청라상][남북]도|경기도|강원도")
BIG = {"상급종합", "종합병원", "병원", "치과병원", "요양병원", "한방병원", "정신병원"}
# 이름 규칙으로는 알 수 없는 줄임말 (공식 홈페이지에서 쓰는 이름)
NICK = {"이화여자대학교의과대학부속목동병원": ["이대목동병원"], "이화여자대학교의과대학부속서울병원": ["이대서울병원"],
        "고려대학교의과대학부속구로병원": ["고려대학교구로병원"], "학교법인고려중앙학원고려대학교의과대학부속병원": ["고려대학교안암병원"],
        "연세대학교의과대학세브란스병원": ["신촌세브란스병원", "연세대학교세브란스병원"], "인하대학교의과대학부속병원": ["인하대학교병원"],
        "의료법인길의료재단길병원": ["가천대길병원", "가천대학교길병원"]}


def aliases(n, kind):
    """정식 이름, 법인과 학교 이름을 뺀 이름, 널리 쓰는 줄임말"""
    k0 = key(n)
    out = {k0, *NICK.get(k0, [])}
    if kind in BIG or re.search(r"(재단|법인|조합|공단)\s", n):
        t = re.sub(r"\([^)]*\)", "", n).strip()
        for m in MARK.finditer(t):
            k = key(t[m.end():])
            if len(k) >= 3 and not re.match(r"(의과대학|부속|직장|강남의원|강남치과)", k) and k not in ("치과병원", "한방병원", "요양병원", "직영병원"):
                out.add(k)
    return {k for k in out if len(k) > 1}


def shard(k):
    return (ord(k[0]) * 31 + ord(k[1])) % SHARDS


spec = defaultdict(list)
for x in rd("hira/5"):
    if int(x["과목별 전문의수"] or 0) > 0:
        spec[x["암호화요양기호"]].append([x["진료과목코드명"], int(x["과목별 전문의수"])])
ok = defaultdict(list)
for x in rd("hira/11"):
    ok[x["암호화요양기호"]].append(x["검색코드명"])
hours = {}
for x in rd("hira/4"):
    d = []
    if (x["진료시작시간_일요일"] or "0").strip("0"):
        d.append("일요일")
    if (x["진료시작시간_토요일"] or "0").strip("0"):
        d.append("토요일")
    if any(int(re.sub(r"\D", "", x[f"진료종료시간_{w}요일"] or "") or 0) >= 1900 for w in "월화수목금"):
        d.append("평일 저녁 7시 이후")
    if x["응급실_야간_운영여부"] == "Y":
        d.append("야간 응급실")
    if d:
        hours[x["암호화요양기호"]] = d

put = defaultdict(list)
n1 = 0
count, dots, fine, gu, mid = Counter(), set(), set(), set(), defaultdict(list)
area = lambda a: [w for w in a.split()[1:3] if re.search(r"[시군구]$", w)]


def xy(x):
    """좌표를 소수 넷째 자리까지 남긴다. 바탕 지도에 쓸 점과 시군구 가운데 자리도 함께 모은다."""
    try:
        p = [round(float(x["좌표(X)"]), 4), round(float(x["좌표(Y)"]), 4)]
    except ValueError:
        return []
    if not (124 < p[0] < 132 and 33 < p[1] < 39):
        return []
    a = x["주소"].split()
    dots.add((round(p[0] * 100), round(p[1] * 100)))
    fine.add((round(p[0] * 1000) - 124000, round(p[1] * 1000) - 33000))
    gu.update(area(x["주소"]))
    for n in range(2, 4):
        mid[" ".join(a[:n])].append(p)
    return p


for x in rd("hira/1"):
    i, name = x["암호화요양기호"], x["요양기관명"].strip()
    s = sorted(spec.get(i, []), key=lambda t: -t[1])
    rec = ["h", name, x["종별코드명"], re.sub(r"((?:로|길) ?\d+)-0(?=[, ]|$)", r"\1", re.sub(r",?\s*\([^()]*\)\s*$", "", x["주소"]).strip()), x["전화번호"], x["개설일자"][:7],
           int(x["총의사수"] or 0), s[:6], ok.get(i, []), hours.get(i, []), xy(x), x["읍면동"].strip()]
    count[name] += 1
    ks = aliases(name, x["종별코드명"])
    n1 += 1
    for k in ks:
        put[shard(k)].append([k, rec])



def center(a):  # 요양원 자료에는 좌표가 없어서 그 시군구 의료기관들의 가운데 자리를 쓴다
    l = mid.get(a)
    return [round(sorted(p[i] for p in l)[len(l) // 2], 4) for i in (0, 1)] if l else []


last = {}
for x in rd("ltc"):
    if x["평가등급"] not in "ABCDE" or not x["평가등급"]:
        continue
    kind = re.sub(r"^\d+\.", "", x["급여종류"])
    kind = {"입소시설30인이상": "요양원(30인 이상)", "입소시설10이상30인미만": "요양원(30인 미만)", "입소시설10인미만": "요양원(10인 미만)"}.get(kind, kind)
    g = (x["장기요양기관기호"], kind)
    if g not in last or last[g]["평가일자"] < x["평가일자"]:
        last[g] = x
inst = defaultdict(list)
for (i, kind), x in last.items():
    inst[i].append([kind, x["평가등급"], x["평가일자"][:7], x])
for i, v in inst.items():
    v.sort(key=lambda t: t[2], reverse=True)
    x = v[0][3]
    rec = ["l", x["장기요양기관명"].strip(), "장기요양기관", f'{x["관할시도명"]} {x["관할시군구명"]}'.strip(), "", "", 0, [t[:3] for t in v], [], [], center(f'{x["관할시도명"]} {x["관할시군구명"]}'.strip()), ""]
    gu.update(area(rec[3]))
    for k in aliases(rec[1], ""):
        put[shard(k)].append([k, rec])

shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT)
for s, rows in put.items():
    json.dump(rows, open(f"{OUT}/{s}.json", "w"), ensure_ascii=False, separators=(",", ":"))
json.dump({"dots": [v for d in sorted(dots) for v in d], "gu": sorted(gu)}, open(f"{OUT}/map.json", "w"), ensure_ascii=False, separators=(",", ":"))
array("H", [v for d in sorted(fine) for v in d]).tofile(open(f"{OUT}/dots.bin", "wb"))
dup = sum(v for v in count.values() if v > 1)  # 이름이 글자까지 똑같은 곳이 또 있는 의료기관 수
json.dump({"shards": SHARDS, "dup": dup, "hira": n1, "ltc": len(inst), "hiraDate": "2026년 9월", "ltcDate": "2026년 6월"}, open(f"{OUT}/meta.json", "w"), ensure_ascii=False)
print(n1, len(inst), len(put), sum(os.path.getsize(f"{OUT}/{f}") for f in os.listdir(OUT)) // 1024, "KB", max(os.path.getsize(f"{OUT}/{f}") for f in os.listdir(OUT)) // 1024, "KB max")
