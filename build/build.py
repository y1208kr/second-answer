#!/usr/bin/env python3
"""두 번째 대답: 정적 페이지 생성기.

사용법: python3 build/build.py <data 폴더> <출력 폴더> <공개 주소>
data 폴더: questions.json(분야와 질문 목록), weeks/<slug>.json(서버 함수 응답)
"""
import hashlib, html, itertools, json, os, re, shutil, sys
from collections import Counter, defaultdict
from urllib.parse import quote, urlparse

SRC, OUT, BASE = sys.argv[1], sys.argv[2], sys.argv[3].rstrip("/")
HERE = os.path.dirname(os.path.abspath(__file__))
GR = "https://www.genrank.com/ko-kr"
e = lambda s: html.escape(str(s), quote=True)
STROKES = ["M3 4H21", "M12 4V20", "M12 11H19", "M6 10V20", "M2 20H22"]
cfg = json.load(open(f"{SRC}/questions.json"))
OFFICIAL = json.load(open(f"{HERE}/official.json"))
API, ANON = cfg["api"], cfg["anon"]
MATCH = json.load(open(f"{HERE}/match.json"))  # build/stats.js가 만든 정부 자료 대조 결과
META = json.load(open(f"{HERE}/../site/r/meta.json"))
REG = set(MATCH["categories"])
CONF = json.load(open(f"{HERE}/confirmed.json"))
NEAR = json.load(open(f"{HERE}/near.json"))  # build/near.js가 만든, AI가 말한 곳과 시군구의 거리 자료
TRACE = json.load(open(f"{HERE}/source.json"))  # build/source.js가 만든, AI가 참고한 페이지의 지역 기록


def reg_lines(r):  # site/check.js의 lines와 같다
    ym = lambda t: f"{t[:4]}년 {int(t[5:7])}월"
    if r[0] == "l":
        return [(k, f"평가등급 {g} ({ym(d)} 평가)") for k, g, d in r[7]]
    out = [("종류", r[2])] + ([("개설 시기", ym(r[5]))] if r[5] else [])
    out.append(("전문의", ", ".join(f"{k} {n}명" for k, n in r[7]) or "자료에 적힌 전문의가 없습니다"))
    if r[8]:
        out.append(("전문병원 지정", ", ".join(r[8])))
    if r[9]:
        out.append(("주말과 야간 진료", ", ".join(r[9])))
    return out


def reg_html(name):
    m = MATCH["names"].get(name)
    if not m:
        return ""
    if m["how"] == "none":
        return '<div class="reg"><p class="state none">이 이름으로는 정부 자료에서 찾지 못했습니다.</p></div>'
    if m["n"] > 1:
        return f'<div class="reg"><p class="state many">같은 이름이 전국에 <b>{m["n"]}곳</b> 있습니다.</p><p><a href="{BASE}/which/?n={quote(name)}">AI가 말한 곳이 어디인지 찾기</a></p></div>'
    r = m["hit"][0]
    dl = "".join(f"<div><dt>{e(k)}</dt><dd>{e(v)}</dd></div>" for k, v in reg_lines(r))
    return f'<div class="reg"><p class="state">정부 자료에 있는 곳입니다.</p><p class="addr">{e(r[3])}</p><dl>{dl}</dl></div>'


def marks(n):
    return "".join('<svg viewBox="0 0 24 24" aria-hidden="true">' + "".join(f'<path d="{d}"/>' for d in STROKES[:min(5, n - i)]) + "</svg>" for i in range(0, n, 5))


def day(w):
    y, m, d = w.split("-")
    return f"{y}년 {int(m)}월 {int(d)}일"


def has_final(s):  # 받침 여부
    s = re.sub(r"[^가-힣]", "", s[-1:])
    return bool(s) and (ord(s) - 0xAC00) % 28 > 0


def load(slug):
    r = json.load(open(f"{SRC}/weeks/{slug}.json"))
    names, at, answers, cites, models = [], {}, [], defaultdict(list), {}
    for w in reversed(r["weeks"]):
        models.update(w["models"])
        for a in w["answers"]:
            idx = []
            for s, n in a["n"]:
                if s not in at:
                    at[s] = len(names)
                    names.append([s, n])
                if at[s] not in idx:
                    idx.append(at[s])
                for c in a["c"]:
                    if len(cites[s]) < 4 and c[0] not in [x[0] for x in cites[s]]:
                        cites[s].append(c)
            answers.append({"w": w["week"], "m": a["m"], "n": idx})
    q = {"slug": slug, "category": r["category"], "text": r["weeks"][0]["text"], "weeks": [w["week"] for w in r["weeks"]],
         "names": names, "answers": answers, "models": {k: v for k, v in models.items() if any(a["m"] == k for a in answers)}, "cites": cites}
    q["count"] = Counter(i for a in answers for i in a["n"])
    q["pair"] = pairs(answers)
    return q


def pairs(answers):
    """같은 AI가 한 주 뒤에 낸 답에 이름이 다시 나온 수와 전체 수."""
    by = defaultdict(dict)
    for a in answers:
        by[a["m"]][a["w"]] = set(a["n"])
    weeks = sorted({a["w"] for a in answers})
    hit = tot = 0
    for m in by.values():
        for x, y in itertools.pairwise(weeks):
            if x in m and y in m:
                hit += len(m[x] & m[y])
                tot += len(m[x])
    return hit, tot


def pct(p):
    return round(100 * p[0] / p[1]) if p[1] else None


def page(path, title, desc, body, og="home", ld=None, check=False, wide=False, js=()):
    depth = path.count("/")
    up = "../" * depth
    url = f"{BASE}/{path}"
    out = f"{OUT}/{path}index.html"
    os.makedirs(os.path.dirname(out), exist_ok=True)
    doc = f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{e(url)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="두 번째 대답">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{e(url)}">
<meta property="og:image" content="{BASE}/og/{og}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#e8ede8">
<link rel="icon" href="{up}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{up}fonts/fonts.css">
<link rel="stylesheet" href="{up}app.css?v={VER}">
{f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>' if ld else ''}
</head>
<body>
<header class="w{' wide' if wide else ''} top"><a class="brand" href="{up or './'}">두 번째 대답</a><nav><a href="{up}which/">같은 이름</a><a href="{up}findings/">통계</a><a href="{up}about/">방법</a></nav></header>
<main class="w{' wide' if wide else ''}">
{body}
</main>
<footer class="w"><div class="src">출처 <a href="https://www.genrank.com/ko-kr">GenRank.com</a><br>AI의 답은 GenRank.com API로 받아 매주 새로 고칩니다.<br>병원과 요양원 정보의 출처는 <a href="https://www.data.go.kr/data/15051059/fileData.do">건강보험심사평가원_전국 병의원 및 약국 현황</a>({META["hiraDate"]})과 <a href="https://www.data.go.kr/data/15104801/fileData.do">국민건강보험공단_장기요양기관 평가 결과</a>({META["ltcDate"]})입니다.<br>자주 나왔다고 더 좋은 곳은 아닙니다. 어떤 업체와도 관계없이 만든 비영리 사이트입니다.</div></footer>
{'<script src="%smatch.js?v=%s" defer></script><script src="%scheck.js?v=%s" defer></script>' % (up, VER, up, VER) if check else ''}{"".join(f'<script src="{up}{x}.js?v={VER}" defer></script>' for x in (js or ("app",)))}
</body>
</html>
"""
    open(out, "w").write(doc)
    PAGES.append(url)


def ent(s, n):
    return f'<a href="{GR}/e/{quote(s, safe="")}">{e(n)}</a>'


def official(cat):
    o = next((v for k, v in OFFICIAL.items() if cat in v["categories"]), None)
    if not o:
        return ""
    links = "".join(f'<li><a href="{e(l["url"])}" rel="noopener">{e(l["name"])}</a><small>{e(l["what"])}</small></li>' for l in o["links"])
    return f'<h3>{e(o["title"])}</h3><ul class="qs">{links}</ul>'


PAGES = []
# 고친 화면 파일을 브라우저가 바로 다시 받도록 내용으로 만든 값을 주소에 붙인다
VER = hashlib.sha1(b"".join(open(f"{HERE}/../site/{n}", "rb").read() for n in ("app.js", "app.css", "check.js", "match.js", "clue.js", "finder.js", "near.js"))).hexdigest()[:8]
shutil.rmtree(OUT, ignore_errors=True)
shutil.copytree(f"{HERE}/../site", OUT)
cats = cfg["categories"]  # key, name, group, questions[]
Q = {}
for c in cats:
    c["questions"] = [s for s in c["questions"] if os.path.exists(f"{SRC}/weeks/{s}.json")]
    for s in c["questions"]:
        Q[s] = load(s)
    c["pair"] = tuple(map(sum, zip(*[Q[s]["pair"] for s in c["questions"]]))) if c["questions"] else (0, 0)
cats = [c for c in cats if c["questions"]]
CN = {c["key"]: c for c in cats}
latest = max(q["weeks"][0] for q in Q.values())
brands = defaultdict(list)
for q in Q.values():
    for i, n in q["count"].items():
        brands[tuple(q["names"][i])].append((n, q))
bpage = {s for (s, n), v in brands.items() if sum(x for x, _ in v) >= 8}
bslug = {s: re.sub(r"[^0-9a-z가-힣-]+", "-", s.lower()).strip("-") or "x" for s in bpage}

# 질문 페이지
for s, q in Q.items():
    c = CN[q["category"]]
    T, top = len(q["answers"]), q["count"].most_common()
    once = sum(1 for _, n in top if n == 1)
    models = list(q["models"].values())
    rng = f'{day(q["weeks"][-1])} 주부터 {day(q["weeks"][0])} 주까지'
    first = q["names"][top[0][0]]
    rows = ""
    for i, n in top[:14]:
        sl, nm = q["names"][i]
        more = f'<div class="next"><a href="../../b/{quote(bslug[sl])}/">다른 질문에서는 몇 번 나왔는지 보기</a></div>' if sl in bpage else ""
        rows += f'<li><div class="name">{ent(sl, nm)}</div><div class="marks">{marks(n)}</div><div class="cnt">답 {T}개 중 {n}개</div>{more}{reg_html(nm) if c["key"] in REG else ""}</li>'
    log = ""
    for a in reversed(q["answers"]):
        ns = ", ".join(e(q["names"][i][1]) for i in a["n"]) or "추천한 이름이 없습니다."
        log += f'<li><span>{day(a["w"])} 주, {e(q["models"][a["m"]])}</span>{ns}</li>'
    dom = Counter()
    url = {}
    for cs in q["cites"].values():
        for u, t, d in cs:
            dom[u] += 1
            url[u] = (t, d)
    src = "".join(f'<li><a href="{e(u)}" rel="nofollow noopener">{e(url[u][0])}</a><small>{e(url[u][1])}</small></li>' for u, _ in dom.most_common(5) if urlparse(u).scheme in ("http", "https"))
    p = pct(q["pair"])
    others = "".join(f'<li><a href="../{o}/">{e(Q[o]["text"])}</a></li>' for o in c["questions"] if o != s)
    data = {k: q[k] for k in ("slug", "text", "weeks", "names", "answers", "models", "cites")} | {"api": API, "anon": ANON, "reg": c["key"] in REG}
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    body = f"""<p class="fine"><a href="../../c/{c['key']}/">{e(c['name'])}</a></p>
<h1>{e(q['text'])}</h1>
<p class="lead">AI에게 이 질문을 해 보셨나요? 받은 답을 붙여 넣으면, 추천받은 이름이 다른 답 {T}개에도 나오는지 세어 드립니다.</p>
<form id="ask"><label for="answer">받은 답</label>
<textarea id="answer" placeholder="AI가 준 답을 그대로 붙여 넣으세요. 추천받은 이름만 한 줄에 하나씩 적어도 됩니다."></textarea>
<div class="acts"><button class="go">또 나오는지 확인하기</button><button type="button" class="alt" id="sample">받은 답이 없다면 AI의 실제 답으로 해 보기</button></div>
<p class="fine">붙여 넣은 글은 서버로 보내지 않습니다. <span id="live" role="status">새로 나온 답이 있는지 확인하고 있습니다.</span></p></form>
<div id="result" hidden><p class="fine" id="intro"></p><p class="verdict" id="verdict" role="status"></p><p class="now" id="now"></p><ul class="tally" id="mine"></ul><div id="missed"></div>
<div id="after" hidden><h2 style="margin-top:40px">계약하기 전에</h2><p>AI가 자주 말했다고 해서 믿을 만한 곳이라는 보장은 없습니다. 아래에서 직접 확인해 보고 결정하세요.</p>{official(c['key'])}<div id="pages"></div>
<div class="acts"><button class="alt" id="copy" type="button">결과 복사하기</button><button class="alt" id="ics" type="button">다음 주에 다시 확인하기 (달력에 저장)</button></div></div></div>
<section><h2>AI가 4주 동안 가장 자주 말한 이름</h2>
<p>GenRank.com이 {rng} {e(', '.join(models))}에 이 질문을 했습니다. 답 {T}개에 이름 {len(q['names'])}개가 나왔는데, 그중 {once}개는 한 번밖에 나오지 않았습니다.</p>
<ul class="tally">{rows}</ul>
<p class="fine" style="margin-top:14px">이름이 한 번 나올 때마다 붉은 획을 하나씩 그었습니다. 다섯 번이면 바를 정(正) 자가 됩니다.</p></section>
<section><h2>일주일 뒤에 다시 물었더니</h2><p>{f'같은 AI에게 일주일 뒤에 똑같이 물었더니, 지난주에 말한 이름의 {p}%가 또 나왔습니다.' if p is not None else '답이 많지 않아 또 나온 비율은 계산하지 않았습니다.'}</p>
<details><summary>답 {T}개 모두 보기</summary><ul class="log">{log}</ul></details>
{f'<h3>AI가 참고한 페이지</h3><ul class="qs">{src}</ul>' if src else ''}
<p style="margin-top:18px"><a href="{GR}/q/{s}">GenRank.com에서 이 질문의 순위 보기</a></p></section>
<section><h2>{e(c['name'])}에 관한 다른 질문</h2><ul class="qs">{others}</ul></section>
<script type="application/json" id="data">{js}</script>"""
    page(f"q/{s}/", f"{q['text']} AI에게 다시 물어본 결과 | 두 번째 대답",
         f"AI가 4주 동안 낸 답 {T}개에 이름 {len(q['names'])}개가 나왔습니다. 가장 자주 나온 이름은 {first[1]}({top[0][1]}번)입니다. 내가 추천받은 이름도 또 나오는지 확인해 보세요.",
         body, og=f"q-{s}", check=c["key"] in REG, ld={"@context": "https://schema.org", "@type": "WebPage", "name": q["text"], "url": f"{BASE}/q/{s}/", "inLanguage": "ko", "dateModified": q["weeks"][0], "isBasedOn": f"{GR}/q/{s}"})

# 분야 페이지
for c in cats:
    li = ""
    for s in c["questions"]:
        q = Q[s]
        li += f'<li><a href="../../q/{s}/">{e(q["text"])}</a><small>답 {len(q["answers"])}개에 이름 {len(q["names"])}개가 나왔고, {sum(1 for n in q["count"].values() if n == 1)}개는 한 번만 나왔습니다.</small></li>'
    p = pct(c["pair"])
    body = f"""<h1>{e(c['name'])}, AI는 매번 같은 이름을 말할까요?</h1>
<p class="lead">같은 AI에게 일주일 뒤에 똑같이 물었더니, 지난주에 말한 이름의 {p}%가 또 나왔습니다.</p>
<p class="fine">질문 {len(c['questions'])}개를 {day(latest)} 주까지 4주 동안 물어본 결과입니다.</p>
<section><h2>어떤 질문을 하셨나요?</h2><ul class="qs">{li}</ul></section>
<section><h2>계약하기 전에 확인할 곳</h2>{official(c['key']) or '<p>이 분야는 업체를 조회할 수 있는 공식 사이트를 찾지 못했습니다.</p>'}
<p style="margin-top:18px"><a href="{GR}/c/{c['key']}">GenRank.com에서 {e(c['name'])} 순위 보기</a></p></section>"""
    page(f"c/{c['key']}/", f"{c['name']} AI 추천, 일주일 뒤에도 나온 이름은 {p}% | 두 번째 대답",
         f"AI에게 {c['name']}를 추천받으셨나요? 같은 질문을 일주일 뒤에 다시 했더니 {p}%만 또 나왔습니다. 추천받은 이름이 또 나오는지 확인해 보세요." if not has_final(c['name']) else f"AI에게 {c['name']}을 추천받으셨나요? 같은 질문을 일주일 뒤에 다시 했더니 {p}%만 또 나왔습니다. 추천받은 이름이 또 나오는지 확인해 보세요.",
         body, og=f"c-{c['key']}")
groups = {}
for c in cats:
    groups.setdefault(c["group"], []).append(c)
body = "<h1>AI에게 무엇을 물어보셨나요?</h1><p class=\"lead\">한 번 정하면 바꾸기 어려운 계약과 구매만 모았습니다.</p>" + "".join(
    f'<section><h2>{e(g)}</h2><ul class="qs">' + "".join(f'<li><a href="{c["key"]}/">{e(c["name"])}</a><small>{e(Q[c["questions"][0]]["text"])}</small></li>' for c in cs) + "</ul></section>" for g, cs in groups.items())
page("c/", "분야별로 보기 | 두 번째 대답", "요양원, 산후조리원, 노무사, 이사 업체처럼 한 번 정하면 바꾸기 어려운 곳을 AI에게 추천받았다면, 그 이름이 또 나오는지 분야별로 확인해 보세요.", body, og="list")

# 이름 페이지
for (s, n), v in brands.items():
    if s not in bpage:
        continue
    v.sort(key=lambda x: -x[0])
    li = "".join(f'<li><div class="name" style="font-size:18px"><a href="../../q/{q["slug"]}/">{e(q["text"])}</a></div><div class="marks">{marks(k)}</div><div class="cnt">답 {len(q["answers"])}개 중 {k}개</div></li>' for k, q in v)
    tot, al = sum(k for k, _ in v), sum(len(q["answers"]) for _, q in v)
    q0 = v[0][1]
    body = f"""<p class="fine"><a href="../../c/{q0['category']}/">{e(CN[q0['category']]['name'])}</a></p><h1>AI는 {e(n)}{'을' if has_final(n) else '를'} 몇 번이나 말했을까요?</h1>
<p class="lead">질문 {len(v)}개에 AI가 낸 답 {al}개 가운데 {tot}개에 이 이름이 나왔습니다.</p><p class="fine">{day(latest)} 주까지 4주 동안 나온 답을 세었습니다.</p>
<ul class="tally">{li}</ul>{('<section><h2>정부 자료에서 찾은 정보</h2>' + reg_html(n) + '</section>') if n in MATCH["names"] else ''}
<section><h2>계약하기 전에 확인할 곳</h2>{official(q0['category']) or '<p>이 분야는 업체를 조회할 수 있는 공식 사이트를 찾지 못했습니다.</p>'}<p style="margin-top:18px"><a href="{GR}/e/{quote(s, safe='')}">GenRank.com에서 {e(n)} 보기</a></p></section>"""
    page(f"b/{bslug[s]}/", f"{n}, AI가 말한 횟수 | 두 번째 대답", f"{n}{'은' if has_final(n) else '는'} AI가 낸 답 {al}개 가운데 {tot}개에 나왔습니다. 어떤 질문에서 몇 번 나왔는지 볼 수 있습니다.", body, og=f"c-{q0['category']}")

# 알게 된 것
allp = tuple(map(sum, zip(*[c["pair"] for c in cats])))
rank = sorted(cats, key=lambda c: c["pair"][0] / max(1, c["pair"][1]))
low, high = rank[:6], rank[::-1][:6]
once = sum(sum(1 for n in q["count"].values() if n == 1) for q in Q.values())
names = sum(len(q["names"]) for q in Q.values())
answers = sum(len(q["answers"]) for q in Q.values())
none = sum(1 for q in Q.values() for a in q["answers"] if not a["n"])
fmt = lambda cs: "".join(f'<li><a href="../../c/{c["key"]}/">{e(c["name"])}</a><small>이름 {c["pair"][1]}개 중 {c["pair"][0]}개가 일주일 뒤에도 나왔습니다 ({pct(c["pair"])}%)</small></li>' for c in cs)
ONE = round(100 * once / names)
FIND_AI = f"""<h1>AI가 말한 이름의 {ONE}%⁠는 한 번만 나왔습니다</h1>
<p class="lead">질문 {len(Q)}개에 AI가 4주 동안 낸 답 {answers:,}개를 모두 세어 봤습니다. 질문마다 나온 이름을 더하면 {names:,}개입니다. 그 절반이 넘는 {once:,}개는 한 번 나온 뒤로 다시 나오지 않았습니다.</p>
<p>같은 AI에게 일주일 뒤에 똑같이 물었을 때 또 나온 이름은 {pct(allp)}%였습니다. 나머지는 빠지거나 다른 이름으로 바뀌었습니다.</p>
<section><h2>답이 가장 많이 바뀐 분야</h2><p>이런 분야에서 AI의 추천을 한 번만 받고 정했다면, 다른 날에는 다른 곳을 추천받았을 수 있습니다.</p><ul class="qs">{fmt(low)}</ul></section>
<section><h2>답이 잘 바뀌지 않은 분야</h2><p>이런 분야에서는 일주일 뒤에도 같은 이름이 많이 나왔습니다. 그래도 나에게 맞는 곳인지는 따로 따져 봐야 합니다.</p><ul class="qs">{fmt(high)}</ul></section>
<section><h2>이름이 없는 답</h2><p>답 {answers:,}개 중 {none:,}개에는 추천한 이름이 하나도 없었습니다.</p></section>
<p class="fine">분야 {len(cats)}개의 질문을 {day(latest)} 주까지 4주 동안 물어본 결과입니다.</p>"""
places = MATCH["names"]
same = {n: m for n, m in places.items() if m["how"] == "same"}
many = {n: m for n, m in same.items() if m["n"] > 1}
found = sum(1 for m in places.values() if m["how"] != "none")
MANY = round(100 * len(many) / len(same))
top_same = sorted(many.items(), key=lambda t: -t[1]["n"])
orth = [places[r[0]] for r in MATCH["categories"]["services-health-orthodontics"]["rows"] if r[2] != "none"]
orth = [m["hit"][0] for m in orth if m["n"] == 1 and m["hit"][0][0] == "h"]
orth_yes = sum(1 for r in orth if any("교정" in t[0] for t in r[7]))
body = FIND_AI
page("findings/ai/", f"AI 추천의 {ONE}%는 한 번만 나왔습니다 | 두 번째 대답", f"AI의 답 {answers:,}개를 세어 보니 한 번만 나온 이름이 {ONE}%였습니다. 답이 가장 많이 바뀐 분야와 잘 바뀌지 않은 분야도 볼 수 있습니다.", body, og="once")

sl = lambda l: "".join(f'<li><a class="name" href="{BASE}/which/?n={quote(re.sub(r" *[(].*[)]", "", n))}">{e(re.sub(r" *[(].*[)]", "", n))}</a><b>{m["n"]}곳</b></li>' for n, m in l)
body = f"""<h1>AI가 말한 병원 이름 다섯 개 중 하나는 여러 병원이 함께 쓰는 이름입니다</h1>
<p class="lead">AI가 4주 동안 말한 병원, 치과, 요양원 이름 {len(places):,}개를 정부 자료에서 찾아봤습니다. 이름이 바로 맞은 {len(same)}개 가운데 {len(many)}개({MANY}%)는 같은 이름을 쓰는 곳이 두 군데 이상이었습니다.</p>
<p>AI가 이름만 말했다면 어느 지역의 어느 곳을 추천한 것인지 알 수 없습니다. 주소를 확인하지 않고 전화하면 전혀 다른 곳에 연락할 수도 있습니다.</p>
<section><h2>같은 이름이 가장 많았던 곳</h2><ul class="same">{sl(top_same[:12])}</ul></section>
<section><h2>교정 치과로 추천받은 곳에 교정 전문의가 있을까요?</h2><p>AI가 치아교정 질문에 말한 치과 가운데 정부 자료에서 한 곳으로 확인된 곳은 {len(orth)}곳입니다. 그중 정부 자료에 치과교정과 전문의가 적힌 곳은 {orth_yes}곳이었습니다. 나머지 {len(orth) - orth_yes}곳에는 적혀 있지 않았습니다.</p><p>전문의가 없어도 교정 진료를 할 수 있으니 나쁜 곳이라는 뜻은 아닙니다. 전문의에게 받고 싶다면 예약하기 전에 물어보세요.</p></section>
<section><h2>찾지 못한 이름</h2><p>{len(places):,}개 중 {len(places) - found}개는 정부 자료에서 찾지 못했습니다. 정식 이름과 다른 줄임말이거나, 자료가 나온 뒤에 문을 연 곳일 수 있습니다. AI가 없는 곳을 말했다고 볼 근거는 아닙니다.</p></section>
<section><h2>AI의 답은 얼마나 자주 바뀔까요?</h2><p>질문 {len(Q)}개에서 나온 이름의 {ONE}%는 4주 동안 한 번만 나왔습니다. <a href="ai/">분야별로 보기</a></p></section>
<p class="fine">AI의 답은 GenRank.com에서 받은 {day(latest)} 주까지의 4주 치입니다. 병원 자료는 건강보험심사평가원의 {META["hiraDate"]} 자료, 요양원 자료는 국민건강보험공단의 {META["ltcDate"]} 자료입니다.</p>"""
page("findings/", f"AI가 말한 병원 이름의 {MANY}%는 같은 이름이 여러 곳 | 두 번째 대답", f"AI가 말한 병원과 요양원 이름 {len(places):,}개를 정부 자료와 맞춰 봤습니다. 이름이 바로 맞은 {len(same)}개 중 {len(many)}개는 같은 이름이 두 곳 이상이었습니다.", body, og="findings")

body = f"""<h1>지역을 묻지 않았는데 AI가 참고한 지역 추천 글</h1>
<p class="lead">GenRank.com이 AI에게 한 병원과 요양원 질문에는 지역이 들어 있지 않습니다. 참고한 페이지의 제목을 볼 수 있는 답 {TRACE["answers"]}개 가운데 {TRACE["local"]}개는 특정 지역의 추천 글을 참고했습니다.</p>
<p>{e(", ".join(TRACE["blind"]))}의 답에는 참고한 페이지의 제목이 없고 사이트 주소만 있어서 이 셈에서 뺐습니다. 답 하나에 저장한 페이지는 여섯 개까지라서 실제로는 더 많을 수 있습니다.</p>
<p>세는 방법은 이렇습니다. AI가 참고한 페이지의 제목에 시도나 시군구 이름이 있고 &lsquo;추천&rsquo;, &lsquo;TOP&rsquo;, &lsquo;BEST&rsquo;, &lsquo;5곳&rsquo; 같은 말이 함께 있으면 지역 추천 글로 봤습니다. 제목만 보고 셌기 때문에 병원 한 곳의 후기나 홍보 글이 섞여 있을 수 있습니다.</p>
<h2>제목의 지역으로 한 곳을 찾은 결과는 얼마나 맞을까요?</h2>
<p>{day(CONF["day"])}에 참고한 페이지를 직접 열어 이름 {len(CONF["yes"]) + len(CONF["no"])}개를 확인했습니다. {len(CONF["yes"])}개는 그 페이지에 같은 이름이 있었고, 적힌 지역이나 주소도 이 앱이 찾은 곳과 맞았습니다. 나머지 {len(CONF["no"])}개는 페이지에서 이름을 찾지 못해 결과에서 뺐습니다.</p>""" + "".join(
    f'<section><h2>{day(w)} 주</h2><ul class="log">' + "".join(f'<li><span>{e(x["model"])}</span><a href="{GR}/q/{x["q"]}">{e(x["text"])}</a><br>' + "<br>".join(f'{e(g)}: <a href="{e(u)}" rel="nofollow noopener">{e(t)}</a>' for t, u, g in x["pages"]) + "</li>" for x in TRACE["log"] if x["week"] == w) + "</ul></section>" for w in sorted({x["week"] for x in TRACE["log"]}, reverse=True))
page("findings/source/", "지역을 묻지 않았는데 AI가 참고한 지역 추천 글 | 두 번째 대답", f"AI가 병원과 요양원 질문에 낸 답 중 참고한 페이지의 제목을 볼 수 있는 {TRACE['answers']}개 가운데 {TRACE['local']}개는 특정 지역의 추천 글을 참고했습니다. 어떤 글이었는지 모두 볼 수 있습니다.", body, og="source")

body = f"""<h1>이렇게 찾고 셉니다</h1>
<h3>가까운 병원을 말한 답을 세는 방법</h3><p>GenRank.com은 여러 AI에게 병원과 요양원을 추천해 달라는 질문 {len(NEAR["qs"])}개를 매주 합니다. 이 질문에는 사는 곳이 들어 있지 않습니다. 두 번째 대답은 답에 나온 이름을 정부 자료에서 찾아 좌표를 붙이고, 고른 시군구에서 30km 안에 있는 곳이 하나라도 있으면 가까운 병원을 말한 답으로 셉니다. 거리는 직선으로 쟀고, 시군구의 위치는 그곳에 있는 의료기관들의 가운데로 정했습니다.</p>
<p>AI가 낸 답 {NEAR["all"]}개 중 {NEAR["unnamed"]}개는 병원 이름이 없거나 정부 자료에서 찾은 이름이 하나도 없어서 뺐습니다. 남은 답 {len(NEAR["answers"])}개 중 {NEAR["mixed"]}개에는 찾지 못한 이름이 섞여 있습니다. 이름이 같은 곳이 여러 군데면 그중 하나만 가까이 있어도 가까운 곳을 말한 것으로 봤습니다. 요양원은 자료에 시군구까지만 있어서 그 지역 가운데에 있는 것으로 계산했습니다. 30km는 자동차로 오갈 만한 거리로 이 앱이 정한 기준이고, 다른 연구에서 가져온 값은 아닙니다.</p>
<h3>다시 받은 답을 확인하는 방법</h3><p>붙여 넣은 답에서 병원 이름을 뽑아 정부 자료에서 찾습니다. AI가 주소나 전화번호를 함께 말했으면 정부 자료와 같은지 먼저 보고, 말하지 않았으면 고른 시군구에서 30km 안에 그 이름이 있는지 봅니다. 가까이에 같은 이름이 여러 곳이면 어느 곳인지 정하지 않고 주소를 다시 물어보라고 알려 줍니다.</p>
<h3>AI가 참고한 페이지로 한 곳을 찾는 방법</h3><p>GenRank.com에는 AI가 답할 때 참고한 페이지의 제목과 주소가 있습니다. 제목이 &lsquo;강릉 사랑니 발치 치과 추천 5곳&rsquo;처럼 한 시군구의 여러 곳을 소개하는 글이면 그 지역을 읽습니다. 같은 이름을 쓰는 곳 가운데 그 지역에 있는 곳이 하나뿐이면 그곳을 보여 줍니다. 참고한 페이지는 답 하나에 여러 개이고 어느 이름이 어느 페이지에서 나왔는지는 적혀 있지 않으니, 전화하기 전에 페이지를 열어 확인하세요. <a href="{BASE}/findings/source/">직접 확인한 결과 보기</a></p>
<h3>정부 자료에서 찾는 방법</h3><p>붙여 넣은 글에서 병원, 치과, 요양원 이름을 뽑아 정부가 공개한 {META["hira"]:,}개 의료기관과 {META["ltc"]:,}개 장기요양기관의 이름과 맞춰 봅니다. 띄어쓰기와 괄호는 무시하고, 치과와 치과의원처럼 끝말만 다른 이름은 같은 것으로 봅니다. 지점 이름이나 지역 이름이 붙어 있으면 떼고 다시 찾습니다.</p>
<h3>두 번째 대답으로 한 곳을 찾는 방법</h3><p>AI가 다시 해 준 답에서 시도, 시군구, 동, 도로명 주소, 전화번호를 읽습니다. 넓은 지역부터 차례로 맞춰 보고, 맞지 않는 곳을 지도에서 지웁니다. 도로명 주소나 전화번호가 맞는 곳이 있으면 그곳을 보여 주고, 정부 자료에 그 주소가 없으면 없다고 알려 줍니다. 병원 이름에 들어 있는 서울이나 강남 같은 말은 지역으로 읽지 않습니다. 가까운 순서로 볼 때 쓰는 위치는 브라우저 안에서 거리를 재는 데만 씁니다.</p>
<h3>찾은 정보의 한계</h3><p>의료기관은 {META["hiraDate"]}, 장기요양기관은 {META["ltcDate"]}에 나온 자료입니다. 그 뒤에 옮기거나 문을 닫은 곳은 다를 수 있으니 전화로 확인하세요. 산후조리원, 동물병원, 심리상담센터는 이 자료에 없습니다. 이름이 같다고 AI가 말한 바로 그곳이라고 단정할 수는 없습니다.</p>
<h2 style="margin-top:44px">다시 나온 횟수를 세는 방법</h2>
<p class="lead">GenRank.com은 매주 여러 AI에게 같은 질문을 하고 그 답을 공개합니다. 두 번째 대답은 최근 4주 동안 나온 답을 받아, 이름마다 답 몇 개에 나왔는지 셉니다.</p>
<h3>받은 답에서 이름을 찾는 방법</h3><p>붙여 넣은 글에서 띄어쓰기와 괄호를 지우고, 4주 동안 나온 이름이 들어 있는지 찾습니다. 번호나 글머리표가 있는 줄에서 처음 보는 이름이 나오면 0번으로 표시합니다. 계산은 모두 지금 쓰는 브라우저에서 하고, 글은 서버로 보내지 않습니다.</p>
<h3>일주일 뒤에 또 나온 비율</h3><p>같은 AI가 지난주에 낸 답과 이번 주에 낸 답을 비교해, 지난주 이름이 이번 주에도 얼마나 나왔는지 계산합니다. 그 사이에 AI의 모델이 바뀌었으면 비교하지 않습니다.</p>
<h3>이 숫자로 알 수 없는 것</h3><p>자주 나온 이름이 더 좋은 곳인지는 알 수 없습니다. 답이 왜 바뀌었는지도 알 수 없습니다. 우연일 수도 있고, AI가 읽은 페이지가 바뀌었을 수도 있습니다. 질문을 조금 다르게 하면 결과도 달라질 수 있습니다. 같은 업체가 GenRank.com에 두 가지 이름으로 올라 있으면 따로 셉니다.</p>
<h3>참고한 연구</h3><p>같은 질문을 여러 번 해서 AI의 브랜드 추천이 얼마나 달라지는지 재는 방법은 <a href="https://arxiv.org/abs/2609.04047">Żatuchin(2026)</a>의 논문에 나옵니다. 아직 동료심사를 거치지 않은 논문입니다.</p>
<h3>자료 출처</h3><p>AI의 답은 모두 <a href="https://www.genrank.com/ko-kr">GenRank.com</a>에서 받았습니다. 매주 새 답이 나오면 서버가 한 번만 받아 저장해 두고 씁니다. 코드는 <a href="https://github.com/y1208kr/second-answer">GitHub</a>에 있습니다.</p>
<h3>만든 방법</h3><p>코드와 문구는 Claude의 도움을 받아 만들었습니다. 글꼴은 함렛과 IBM Plex Sans KR을 썼습니다.</p>"""
page("about/", "방법과 한계 | 두 번째 대답", "AI가 말한 곳을 정부 자료에서 어떻게 찾는지, 찾은 결과로 무엇을 알 수 없는지 설명합니다.", body, og="about")

# 첫 화면
wk = {}
for s_, q in Q.items():
    now = Counter(i for a in q["answers"] if a["w"] == latest for i in a["n"])
    wk[s_] = [q["text"], [[n, now[i], k] for i, (k, n) in enumerate(q["names"])]]
json.dump({"week": latest, "q": wk}, open(f"{OUT}/names.json", "w"), ensure_ascii=False, separators=(",", ":"))
ex = Q[cfg["example"]]
exa = next(a for a in reversed(ex["answers"]) if sum(MATCH["names"].get(ex["names"][i][1], {}).get("n", 0) > 1 for i in a["n"]) >= 1 and len(a["n"]) >= 5)
exn = [ex["names"][i][1] for i in exa["n"]]
short = lambda n: re.sub(r" *[(].*[)]", "", n)
DUP = 100 * META["dup"] / META["hira"]
# AI가 참고한 페이지의 지역으로 한 곳을 찾은 이름. 이번 주에 나온 것을 앞에 두고, 페이지를 직접 열어 확인한 것을 먼저 고른다
cases = {}
for n, l in TRACE["names"].items():
    x = sorted(l, key=lambda x: (x["week"], bool(x["ok"])))[-1]
    if x["week"] == latest:
        cases[short(n)] = x
cases = sorted(cases.items(), key=lambda t: (not t[1]["ok"], t[1]["addr"].startswith("서울"), -t[1]["n"]))  # 확인한 곳, 서울 밖, 같은 이름이 많은 순서
json.dump({short(n): sorted(l, key=lambda x: x["week"])[::-1] for n, l in TRACE["names"].items()}, open(f"{OUT}/source.json", "w"), ensure_ascii=False, separators=(",", ":"))
if not cases:  # 이번 주에 찾은 곳이 없으면 가장 최근 것을 쓴다
    cases = sorted(((short(n), max(l, key=lambda x: x["week"])) for n, l in TRACE["names"].items()), key=lambda t: t[1]["week"])[::-1][:5]
h, hx = cases[0]
nn, ro = ("은" if has_final(h) else "는"), lambda t: t + ("으로" if has_final(t) and (ord(t[-1]) - 0xAC00) % 28 != 8 else "로")
ask = lambda x: f'<a href="{GR}/q/{x["q"]}">{e(x["text"])}</a>'
tb = "".join(f'<button type="button" data-n="{e(n)}" aria-pressed="{"true" if i == 0 else "false"}">{e(n)}</button>' for i, (n, _) in enumerate(cases[:5]))
def saw(x):
    return f'이 페이지에 그 이름이 있는 것을 {day(x["ok"])}에 직접 열어 확인했습니다.' if x["ok"] else "이 페이지에 그 이름이 있는지는 아직 확인하지 못했습니다. 눌러서 확인해 보세요."
wl = [f"""<li><a class="name" href="./?t={quote(n)}">{e(n)}</a><b>{x["n"]}곳 중 {e(x["region"])}</b><p>질문 {ask(x)}<br>{e(x["model"])}의 답, {day(x["week"])} 주<br>참고한 페이지 <a href="{e(x["url"])}" rel="nofollow noopener">{e(x["title"])}</a>{"" if x["ok"] else "<br>이 페이지에 그 이름이 있는지는 아직 확인하지 못했습니다."}</p></li>""" for n, x in cases]
wl = ["".join(wl[:3]), "".join(wl[3:])]
cl = max(TRACE["byModel"].items(), key=lambda t: t[1][1] / max(1, t[1][0]))
weeks4 = f'{day(min(l["week"] for l in TRACE["log"]))} 주부터 {day(latest)} 주까지'
bm = "".join(f'<li><span class="name">{e(k)}</span><span>답 {v[0]}개 중</span><b>{v[1]}개</b></li>' for k, v in sorted(TRACE["byModel"].items(), key=lambda t: -t[1][1] / max(1, t[1][0])))
TESTABLE, LOCAL = TRACE["answers"], TRACE["local"]
NT, NG = len(NEAR["answers"]), len(NEAR["gu"])
FEW = sum(1 for n in NEAR["count"] if n < NT / 10)
half = sum(1 for n in NEAR["count"] if n < NT / 2)
body = f"""<div id="finder"><div class="first"><h1>AI가 추천한 {e(h)}, {hx["n"]}곳 중 어디일까요?</h1>
<p class="lead">같은 이름이 전국에 {hx["n"]}곳 있어서 이름만으로는 알 수 없습니다. AI가 답할 때 참고한 페이지를 따라가면 어느 지역에 있는 곳인지 찾을 수 있습니다.</p>
<form id="start"><label for="answer">내가 추천받은 병원이나 요양원 찾기</label><textarea id="answer" name="answer" autocomplete="off" rows="1" placeholder="이름이나 AI의 답을 붙여 넣으세요"></textarea>
<p class="tip" id="tip" role="status"></p><div class="acts"><button class="go">어느 곳인지 찾기</button><button type="button" class="alt" id="sample">AI의 실제 답으로 해 보기</button></div></form>
<div id="sampletext" hidden>{e(chr(10).join(exn))}</div></div>
<div class="mapbox"><canvas id="map" role="img" aria-label="같은 이름을 쓰는 곳의 위치를 표시한 지도"></canvas><p class="num"><b id="num">{hx["n"]}</b>곳</p><ol id="clues" aria-live="polite"></ol></div>
<p class="fine" id="slow" role="status" hidden>정부 자료를 불러오는 데 시간이 걸리고 있습니다. 잠시만 기다려 주세요.</p>
<div id="trace"><h2 id="tracehead">AI가 참고한 페이지에 지역이 적혀 있었습니다</h2>
<p class="page" id="tracepage"><a href="{e(hx["url"])}" rel="nofollow noopener">{e(hx["title"])}</a></p>
<dl id="tracelist"><div><dt>AI가 받은 질문</dt><dd>{ask(hx)}</dd></div><div><dt>답한 AI</dt><dd>{e(hx["model"])}, {day(hx["week"])} 주</dd></div><div><dt>찾은 곳</dt><dd>{e(hx["region"])}에 있는 {e(h)}{nn} 한 곳입니다. {e(hx["addr"])}</dd></div></dl>
<p class="fine" id="tracesaw">{saw(hx)}</p></div>
<p class="verdict" id="say" role="status"></p>
<div class="talk"><h2 id="head">전국에 <em>{hx["n"]}곳</em>이 {e(h)}{'이라는' if has_final(h) else '라는'} 이름을 씁니다</h2>
<p class="told" id="told" role="status" hidden></p><div class="reg" id="place" hidden></div>
<div id="rest"></div><div class="acts"><button type="button" class="alt" id="here">지금 있는 곳에서 가까운 순서로 보기</button><button type="button" class="alt" id="undo" hidden>이곳이 아니라면 다시 찾기</button></div>
<div id="askback"><h3>AI에게 이렇게 한 번 더 물어보세요</h3><p class="quote" id="ask2">방금 추천한 {e(h)}{nn} 어디에 있는 곳인가요? 도로명 주소와 전화번호를 알려 주세요.</p><button type="button" class="alt" id="copyask">문장 복사하기</button>
<form id="narrow"><label for="second">AI가 다시 해 준 답이나 참고한 페이지의 제목을 붙여 넣으세요</label><textarea id="second" name="second" autocomplete="off" rows="3" placeholder="주소나 전화번호, 지역 이름이 들어 있으면 됩니다."></textarea><div class="acts"><button class="go">추천한 곳 찾기</button></div></form>
<p class="fine">아직 받은 답이 없다면 이 앱이 지어낸 답으로 먼저 해 보세요. <button type="button" class="alt" id="right">주소가 맞는 답</button> <button type="button" class="alt" id="false">주소가 틀린 답</button></p></div>
</div>
<div class="tries" id="tries"><span class="fine">이번 주에 AI가 말한 이름으로 해 보기</span>{tb}</div></div>
<noscript><p class="warn">다른 이름을 찾으려면 브라우저에서 자바스크립트를 켜야 합니다. <a href="../findings/">같은 이름이 많은 곳</a>은 자바스크립트 없이도 볼 수 있습니다.</p></noscript>
<div id="out"><ul class="places" id="found"></ul><div id="also"></div></div>
<section><h2>이번 주에 어느 곳인지 찾은 이름</h2><p>{day(latest)} 주에 AI가 말한 이름 가운데, 참고한 페이지의 제목에 적힌 지역으로 한 곳을 찾은 이름은 {len(cases)}개입니다. 페이지를 직접 열어 이름을 확인한 것은 {sum(1 for _, x in cases if x["ok"])}개입니다. 매주 월요일에 새로 나온 답으로 바뀝니다.</p><ul class="week">{wl[0]}</ul>{f'<details><summary>나머지 이름 {len(cases) - 3}개 더 보기</summary><ul class="week">{wl[1]}</ul></details>' if len(cases) > 3 else ''}</section>
<section><h2>의료기관 {META["hira"]:,}곳 중 {META["dup"]:,}곳은 이름이 같은 곳이 또 있습니다</h2><p>글자까지 똑같은 이름만 세어도 전국 의료기관의 {DUP:.0f}%입니다. AI가 4주 동안 말한 병원과 요양원 이름도 정부 자료와 바로 맞은 {len(same)}개 가운데 {len(many)}개가 두 곳 이상이었습니다.</p><ul class="same">{sl(top_same[:5])}</ul><p style="margin-top:14px"><a href="../findings/">같은 이름이 많은 곳 더 보기</a></p></section>
<section><h2>좋은 병원인지는 판정하지 않습니다</h2><p>이 화면은 AI가 말한 곳이 어디인지 찾아 주고, AI가 말한 주소와 전화번호를 정부 자료와 비교해 줍니다. 적은 글과 지금 있는 위치는 서버로 보내지 않습니다.</p>
<p class="fine">지도의 작은 점은 모두 실제 의료기관의 위치입니다. 요양원은 자료에 시군구까지만 적혀 있어서 그 지역 가운데에 표시했습니다.</p></section>"""
WHICH = f"AI가 추천한 {h}, {hx['n']}곳 중 어디일까요?"
page("which/", f"{WHICH} | 두 번째 대답", "AI가 병원 이름만 알려 줬다면 어느 곳인지 찾아보세요. 같은 이름을 쓰는 곳을 지도에 모두 보여 주고, AI가 참고한 페이지와 두 번째 대답으로 한 곳을 찾아 줍니다.", body, og="which", check=True, wide=True, js=("clue", "finder", "app"))

# 첫 화면: 사는 곳에서 AI가 말한 병원까지의 거리
json.dump({k: NEAR[k] for k in ("km", "weeks", "models", "qs", "gu", "places", "answers")}, open(f"{OUT}/near.json", "w"), ensure_ascii=False, separators=(",", ":"))
gi = next(i for i, g in enumerate(NEAR["gu"]) if g[:2] == ["강원", "강릉시"])
gk = NEAR["count"][gi]
sd = list(dict.fromkeys(g[0] for g in NEAR["gu"]))
so = "".join(f'<option{" selected" if x == "강원" else ""}>{x}</option>' for x in sd)
go = "".join(f'<option{" selected" if g[1] == "강릉시" else ""}>{g[1]}</option>' for g in NEAR["gu"] if g[0] == "강원")
qg = defaultdict(list)
for i, (s_, t, c) in enumerate(NEAR["qs"]):
    qg[c].append((i, s_, t))
QD = next(i for i, x in enumerate(NEAR["qs"]) if "사랑니" in x[1])
qo = "".join(f'<optgroup label="{e(c)}">' + "".join(f'<option value="{i}"{" selected" if i == QD else ""}>{e(t)}</option>' for i, _, t in l) + "</optgroup>" for c, l in qg.items())
HOME = "사는 곳을 말하지 않으면, AI는 어디 병원을 말할까요?"
body = f"""<div id="near"><div class="intro"><h1>{HOME}</h1>
<p class="lead">AI가 추천한 병원이 실제로 어디에 있는지 정부 자료에서 찾아, 사는 곳에서 가까운지 보여 드립니다.</p>
<fieldset class="where"><legend>사는 곳</legend><select id="sido" name="sido" aria-label="시도" disabled>{so}</select><select id="gu" name="gu" aria-label="시군구" disabled>{go}</select></fieldset>
<button type="button" class="alt" id="locate" disabled>지금 있는 곳으로 고르기</button>
<p class="fine" id="tip0" role="status" hidden></p>
<p class="verdict" id="verdict" role="status">강릉시에 산다고 말하지 않으면, AI의 답 100개 중 <em>{round(100 * gk / NT)}개</em>만 가까운 병원을 말했습니다</p>
<p class="fine" id="basis">4주 동안 나온 답 {NT}개 중 {gk}개입니다. 강릉시 가운데에서 30km 안에 있는 병원과 요양원을 이 앱이 정부 자료의 주소로 찾아 셌습니다.</p></div>
<figure class="nearbox"><canvas id="nearmap" role="img" aria-label="전국 지도에 AI가 말한 병원의 위치와 강릉시에서 30km 안을 표시했습니다."></canvas><figcaption><span class="k1"></span>AI가 말한 곳 <span class="k2"></span>30km 안</figcaption></figure>
<div class="step"><h2>사는 곳을 넣어서 다시 물어보세요</h2>
<label for="q">무엇을 물어볼까요?</label><select id="q" name="q" disabled>{qo}</select>
<p class="quote" id="ask">강원 강릉시에서 {e(NEAR["qs"][QD][1])}. 이름과 도로명 주소, 전화번호를 함께 알려 줘.</p>
<div class="acts"><button type="button" class="line" id="copyask" disabled>문장 복사하기</button></div>
<p class="fine" id="qcount"></p>
<form id="again"><label for="answer">AI가 다시 해 준 답</label><textarea id="answer" name="answer" autocomplete="off" rows="4" placeholder="답을 그대로 붙여 넣으세요. 병원 이름만 적어도 됩니다."></textarea>
<p class="tip" id="tip" role="status"></p>
<div class="acts"><button class="go" id="go" disabled>가까운 곳인지 확인하기</button><button type="button" class="alt" id="sample" disabled>AI가 실제로 한 답으로 해 보기</button></div></form>
<div id="checked" hidden><p class="fine" id="from" hidden></p><h3 class="sum" id="sum" role="status"></h3><ul class="result" id="result"></ul></div></div></div>
<noscript><p class="warn">다른 지역을 고르려면 브라우저에서 자바스크립트를 켜야 합니다. <a href="findings/area/">시군구마다 센 결과</a>는 자바스크립트 없이도 볼 수 있습니다.</p></noscript>
<section id="saved" hidden><h2>저장한 곳</h2><p>이 목록은 지금 쓰는 브라우저에만 저장됩니다. 매주 월요일에 새 답이 들어오니, 다시 열면 AI가 이번 주에도 이 이름을 말했는지 볼 수 있습니다.</p><ul class="places" id="savedlist"></ul><div class="acts"><button type="button" class="alt" id="share">가족에게 보낼 글로 복사하기</button></div></section>
<section><h2 id="nearhead">AI가 말한 강릉시 근처의 곳</h2><p class="fine" id="nearnote">자료를 불러오면 여기에 나옵니다.</p><ul class="result" id="nearlist"></ul><button type="button" class="line" id="nearmore" hidden></button></section>
<section class="two"><div><h2><span class="here">강릉시</span> 근처를 말한 답, 주마다</h2><p>GenRank.com이 매주 같은 질문을 다시 합니다. 새 답은 월요일마다 여기에 들어옵니다.</p><ul class="same models" id="byweek"></ul></div>
<div><h2><span class="here">강릉시</span> 근처를 말한 답, AI마다</h2><p>AI {len(NEAR["models"])}가지에 똑같은 질문 {len(NEAR["qs"])}개를 한 결과입니다.</p><ul class="same models" id="bymodel"></ul></div></section>
<section><h2>전국 시군구 {NG}곳 중 {FEW}곳은 가까운 병원을 말한 답이 열에 하나도 안 됩니다</h2><p>AI가 말한 병원은 서울과 그 둘레에 몰려 있었습니다. 시군구 {half}곳에서는 답의 절반 이상이 가까운 곳을 하나도 말하지 않았습니다. 사는 곳을 말하면 AI의 답이 얼마나 나아지는지는 이 자료로 알 수 없으니, 다시 받은 답을 위에서 확인해 보세요.</p><p><a href="findings/area/">시군구마다 센 결과 모두 보기</a></p></section>
<section><h2>이름만으로는 어느 곳인지 모를 때</h2><p>AI가 말한 {e(h)}{nn} 전국에 {hx["n"]}곳이 있습니다. AI가 참고한 페이지의 제목에 지역이 적혀 있으면 어느 곳인지 찾을 수 있습니다. 제목을 볼 수 있는 답 {TESTABLE}개 중 {LOCAL}개가 특정 지역의 추천 글을 참고했습니다.</p><p><a href="which/">같은 이름 가운데 한 곳 찾기</a></p></section>
<section><h2>좋은 병원인지는 판정하지 않습니다</h2><p>이 앱은 AI가 말한 곳이 어디에 있는지만 찾아 줍니다. 진료를 잘하는지는 알려 주지 않습니다. 큰 수술처럼 먼 병원을 일부러 찾는 경우라면 가깝지 않다고 해서 잘못된 추천은 아닙니다.</p>
<p>고른 곳과 붙여 넣은 글, 지금 있는 위치는 서버로 보내지 않습니다. 노무사나 이사 업체처럼 정부 자료에 없는 분야는 <a href="c/">AI가 같은 이름을 몇 번이나 말했는지</a> 볼 수 있습니다.</p>
<p class="fine">AI가 낸 답 {NEAR["all"]}개 중 정부 자료에서 이름을 하나라도 찾은 {NT}개만 셌습니다. 그중 {NEAR["mixed"]}개에는 찾지 못한 이름이 섞여 있어서 실제로는 가까운 곳이 더 있을 수 있습니다. 이름이 같은 곳이 여럿이면 그중 하나만 30km 안에 있어도 가까운 곳으로 셌으므로, 반대로 더 적을 수도 있습니다. <a href="about/">세는 방법 보기</a></p></section>"""
page("", f"{HOME} | 두 번째 대답", f"AI에게 병원을 추천받기 전에 사는 곳을 골라 보세요. AI가 4주 동안 낸 답에 우리 동네 병원이 몇 번 나왔는지 보여 주고, 다시 받은 답에 나온 병원이 가까이 있는지 정부 자료로 확인해 줍니다.", body, check=True, wide=True, js=("clue", "near"),
     ld={"@context": "https://schema.org", "@type": "WebApplication", "name": "두 번째 대답", "url": f"{BASE}/", "inLanguage": "ko", "applicationCategory": "UtilitiesApplication", "offers": {"@type": "Offer", "price": "0", "priceCurrency": "KRW"}})

tab = ""
for x in sd:
    tab += f'<section><h2>{x}</h2><ul class="same models">' + "".join(f'<li><a class="name" href="{BASE}/?a={quote((g[0] + " " + g[1]).strip())}">{g[1] or "세종시"}</a><span>답 {NT}개 중</span><b>{NEAR["count"][i]}개</b></li>' for i, g in enumerate(NEAR["gu"]) if g[0] == x) + "</ul></section>"
page("findings/area/", f"AI가 가까운 병원을 말한 답, 시군구 {NG}곳에서 센 결과 | 두 번째 대답", f"사는 곳을 넣지 않은 병원과 요양원 질문에 AI가 낸 답 {NT}개를 시군구마다 셌습니다. {FEW}곳은 가까운 곳을 말한 답이 열에 하나도 안 됐습니다.",
     f"""<h1>AI가 가까운 병원을 말한 답은 시군구마다 몇 개였을까요?</h1><p class="lead">사는 곳을 넣지 않은 질문 {len(NEAR["qs"])}개에 AI가 낸 답 {NT}개를 셌습니다. 시군구 가운데에서 30km 안에 있는 병원이나 요양원을 하나라도 말한 답의 수입니다.</p><p>그 지역의 의료 수준을 나타내는 숫자가 아닙니다. 답 하나에 여러 지역의 병원이 함께 나오고 30km 원도 서로 겹치기 때문에, 지역의 숫자를 모두 더해도 {NT}개가 되지 않습니다.</p>{tab}""", og="area")

open(f"{OUT}/sitemap.xml", "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(f"<url><loc>{e(quote(u, safe=':/'))}</loc><lastmod>{latest}</lastmod></url>" for u in PAGES) + "\n</urlset>\n")
open(f"{OUT}/robots.txt", "w").write(f"User-agent: *\nAllow: /\nSitemap: {BASE}/sitemap.xml\n")
open(f"{OUT}/.nojekyll", "w").close()
json.dump({"latest": latest, "questions": len(Q), "answers": answers, "names": names, "once": once, "none": none, "week_repeat": allp,
           "categories": {c["name"]: c["pair"] for c in cats},
           "og": [["home", HOME, 0], ["which", WHICH, 0], ["area", "AI가 가까운 병원을 말한 답은 시군구마다 몇 개였을까요?", 0], ["findings", f"AI가 말한 병원 이름의 {MANY}%⁠는 같은 이름이 여러 곳입니다", 0], ["source", "지역을 묻지 않았는데 AI가 참고한 지역 추천 글", 0], ["about", "AI가 말한 병원을 이렇게 찾습니다", 0], ["list", "AI에게 무엇을 물어보셨나요?", 0], ["once", f"AI가 말한 이름의 {ONE}%⁠는 한 번만 나왔습니다", 0]]
           + [[f"c-{c['key']}", f"{c['name']}, 일주일 뒤에도 나온 이름은 {pct(c['pair'])}%", 0] for c in cats]
           + [[f"q-{s}", q["text"], q["count"].most_common(1)[0][1]] for s, q in Q.items()]}, open(f"{OUT}/../stats.json", "w"), ensure_ascii=False, indent=1)
print(len(PAGES), "pages", len(Q), "questions", latest, "once", ONE, "repeat", pct(allp))
