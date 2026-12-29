#!/usr/bin/env python3
"""두 번째 대답: 정적 페이지 생성기.

사용법: python3 build/build.py <data 폴더> <출력 폴더> <공개 주소>
data 폴더: questions.json(분야와 질문 목록), weeks/<slug>.json(서버 함수 응답)
"""
import html, itertools, json, os, re, shutil, sys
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


def page(path, title, desc, body, og="home", ld=None, root=None):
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
<link rel="stylesheet" href="{up}app.css">
{f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>' if ld else ''}
</head>
<body>
<header class="w top"><a class="brand" href="{up or './'}">두 번째 대답</a><nav><a href="{up}c/">분야</a><a href="{up}findings/">알게 된 것</a><a href="{up}about/">세는 방법</a></nav></header>
<main class="w">
{body}
</main>
<footer class="w"><div class="src">출처 <a href="https://www.genrank.com/ko-kr">GenRank.com</a><br>AI의 답과 측정값은 GenRank.com API에서 받아 매주 갱신합니다.<br>여러 번 나온 이름이 더 좋은 곳이라는 뜻은 아닙니다. 어떤 업체와도 관계가 없는 비영리 작품입니다.</div></footer>
<script src="{up}app.js" defer></script>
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
        more = f'<div class="next"><a href="../../b/{quote(bslug[sl])}/">다른 질문에서는 몇 번 나왔을까</a></div>' if sl in bpage else ""
        rows += f'<li><div class="name">{ent(sl, nm)}</div><div class="marks">{marks(n)}</div><div class="cnt">{T}번 중 {n}번</div>{more}</li>'
    log = ""
    for a in reversed(q["answers"]):
        ns = ", ".join(e(q["names"][i][1]) for i in a["n"]) or "이름을 하나도 말하지 않았습니다."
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
    data = {k: q[k] for k in ("slug", "text", "weeks", "names", "answers", "models", "cites")} | {"api": API, "anon": ANON}
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    body = f"""<p class="fine"><a href="../../c/{c['key']}/">{e(c['name'])}</a></p>
<h1>{e(q['text'])}</h1>
<p class="lead">AI에게 이 질문을 하고 답을 받으셨나요? 그 답을 붙여 넣으면, 여러 AI에게 다시 물은 답 {T}개와 대조해 드립니다.</p>
<form id="ask"><label for="answer">받은 답</label>
<textarea id="answer" placeholder="AI의 답을 그대로 붙여 넣거나, 추천받은 이름을 한 줄에 하나씩 적어 주세요."></textarea>
<div class="acts"><button class="go">다시 물어보기</button><button type="button" class="alt" id="sample">받은 답이 없으면 실제 답 하나로 해 보기</button></div>
<p class="fine">붙여 넣은 글은 이 브라우저 밖으로 나가지 않습니다. <span id="live" role="status">새 측정이 있는지 확인하는 중입니다.</span></p></form>
<div id="result" hidden><p class="fine" id="intro"></p><p class="verdict" id="verdict" role="status"></p><p class="now" id="now"></p><ul class="tally" id="mine"></ul><div id="missed"></div>
<div id="after" hidden><h2 style="margin-top:40px">계약하기 전에</h2><p>여러 번 나온 이름도 AI가 자주 말한다는 뜻일 뿐입니다. 결정은 아래에서 확인한 뒤에 하세요.</p>{official(c['key'])}<div id="pages"></div>
<div class="acts"><button class="alt" id="copy" type="button">결과를 글로 복사</button><button class="alt" id="ics" type="button">다음 측정 뒤에 다시 보기 (달력에 넣기)</button></div></div></div>
<section><h2>다시 물은 답 {T}개에 나온 이름</h2>
<p>{rng} GenRank.com이 {e(', '.join(models))}에 같은 질문을 던졌습니다. 이름 {len(q['names'])}개가 나왔고, 그중 {once}개는 한 번만 나왔습니다.</p>
<ul class="tally">{rows}</ul>
<p class="fine" style="margin-top:14px">붉은 획 하나가 답 하나입니다. 다섯 번이면 바를 정(正) 자가 됩니다.</p></section>
<section><h2>AI가 실제로 말한 이름</h2><p>{f'같은 AI에게 한 주 뒤에 다시 물었을 때, 앞에서 말한 이름의 {p}%가 다시 나왔습니다.' if p is not None else '답이 적어 다시 나온 비율은 계산하지 않았습니다.'}</p>
<details><summary>답 {T}개를 모두 보기</summary><ul class="log">{log}</ul></details>
{f'<h3>AI가 답하면서 참고한 페이지</h3><ul class="qs">{src}</ul>' if src else ''}
<p style="margin-top:18px"><a href="{GR}/q/{s}">GenRank.com에서 이 질문의 순위 보기</a></p></section>
<section><h2>{e(c['name'])}의 다른 질문</h2><ul class="qs">{others}</ul></section>
<script type="application/json" id="data">{js}</script>"""
    page(f"q/{s}/", f"{q['text']} 다시 물으면 바뀌는 이름 | 두 번째 대답",
         f"여러 AI에게 다시 물은 답 {T}개에 이름 {len(q['names'])}개가 나왔습니다. 가장 많이 나온 이름은 {first[1]}, {top[0][1]}번입니다. 받은 답을 붙여 넣어 대조해 보세요.",
         body, og=f"q-{s}", ld={"@context": "https://schema.org", "@type": "WebPage", "name": q["text"], "url": f"{BASE}/q/{s}/", "inLanguage": "ko", "dateModified": q["weeks"][0], "isBasedOn": f"{GR}/q/{s}"})

# 분야 페이지
for c in cats:
    li = ""
    for s in c["questions"]:
        q = Q[s]
        li += f'<li><a href="../../q/{s}/">{e(q["text"])}</a><small>답 {len(q["answers"])}개에 이름 {len(q["names"])}개. 한 번만 나온 이름 {sum(1 for n in q["count"].values() if n == 1)}개.</small></li>'
    p = pct(c["pair"])
    body = f"""<h1>{e(c['name'])}, 다시 물어도 같은 곳을 말할까요?</h1>
<p class="lead">같은 AI에게 한 주 뒤에 다시 물었을 때, 앞에서 말한 이름의 {p}%가 다시 나왔습니다.</p>
<p class="fine">{day(latest)} 주까지 네 번의 주간 측정, 질문 {len(c['questions'])}개 기준</p>
<section><h2>어떤 질문을 하셨나요?</h2><ul class="qs">{li}</ul></section>
<section><h2>계약하기 전에 확인할 곳</h2>{official(c['key']) or '<p>이 분야는 한곳에서 확인할 수 있는 공식 조회처를 찾지 못했습니다.</p>'}
<p style="margin-top:18px"><a href="{GR}/c/{c['key']}">GenRank.com에서 {e(c['name'])} 순위 보기</a></p></section>"""
    page(f"c/{c['key']}/", f"{c['name']} AI 추천, 다시 물으면 {p}%가 그대로 | 두 번째 대답",
         f"AI에게 {c['name']}를 추천받았다면 다시 물은 답과 대조해 보세요. 한 주 뒤에도 다시 나온 이름은 {p}%였습니다." if not has_final(c['name']) else f"AI에게 {c['name']}을 추천받았다면 다시 물은 답과 대조해 보세요. 한 주 뒤에도 다시 나온 이름은 {p}%였습니다.",
         body, og=f"c-{c['key']}")
groups = {}
for c in cats:
    groups.setdefault(c["group"], []).append(c)
body = "<h1>무엇을 추천받으셨나요?</h1><p class=\"lead\">한 번 정하면 되돌리기 어려운 계약과 구매를 골랐습니다.</p>" + "".join(
    f'<section><h2>{e(g)}</h2><ul class="qs">' + "".join(f'<li><a href="{c["key"]}/">{e(c["name"])}</a><small>{e(Q[c["questions"][0]]["text"])}</small></li>' for c in cs) + "</ul></section>" for g, cs in groups.items())
page("c/", "AI에게 추천받은 분야 고르기 | 두 번째 대답", "요양원, 산후조리원, 노무사, 이사, 채용 도구처럼 되돌리기 어려운 선택을 AI에게 물었다면 분야를 골라 대조해 보세요.", body)

# 이름 페이지
for (s, n), v in brands.items():
    if s not in bpage:
        continue
    v.sort(key=lambda x: -x[0])
    li = "".join(f'<li><div class="name" style="font-size:18px"><a href="../../q/{q["slug"]}/">{e(q["text"])}</a></div><div class="marks">{marks(k)}</div><div class="cnt">{len(q["answers"])}번 중 {k}번</div></li>' for k, q in v)
    tot, al = sum(k for k, _ in v), sum(len(q["answers"]) for _, q in v)
    q0 = v[0][1]
    body = f"""<p class="fine"><a href="../../c/{q0['category']}/">{e(CN[q0['category']]['name'])}</a></p><h1>AI는 {e(n)}{'을' if has_final(n) else '를'} 몇 번이나 다시 말했을까요?</h1>
<p class="lead">이 이름이 나온 질문 {len(v)}개의 답 {al}개 가운데 {tot}개에서 나왔습니다.</p><p class="fine">{day(latest)} 주까지 네 번의 주간 측정 기준</p>
<ul class="tally">{li}</ul>
<section><h2>계약하기 전에 확인할 곳</h2>{official(q0['category']) or '<p>이 분야는 한곳에서 확인할 수 있는 공식 조회처를 찾지 못했습니다.</p>'}<p style="margin-top:18px"><a href="{GR}/e/{quote(s, safe='')}">GenRank.com에서 {e(n)} 보기</a></p></section>"""
    page(f"b/{bslug[s]}/", f"{n}, AI가 다시 말한 횟수 | 두 번째 대답", f"{n}{'은' if has_final(n) else '는'} 여러 AI에게 다시 물은 답 {al}개 가운데 {tot}개에서 나왔습니다. 질문마다 몇 번 나왔는지 확인하세요.", body, og=f"c-{q0['category']}")

# 알게 된 것
allp = tuple(map(sum, zip(*[c["pair"] for c in cats])))
rank = sorted(cats, key=lambda c: c["pair"][0] / max(1, c["pair"][1]))
low, high = rank[:6], rank[::-1][:6]
once = sum(sum(1 for n in q["count"].values() if n == 1) for q in Q.values())
names = sum(len(q["names"]) for q in Q.values())
answers = sum(len(q["answers"]) for q in Q.values())
none = sum(1 for q in Q.values() for a in q["answers"] if not a["n"])
fmt = lambda cs: "".join(f'<li><a href="../c/{c["key"]}/">{e(c["name"])}</a><small>말한 이름 {c["pair"][1]}개 가운데 {c["pair"][0]}개가 한 주 뒤에 다시 나옴, {pct(c["pair"])}%</small></li>' for c in cs)
ONE = round(100 * once / names)
body = f"""<h1>AI가 말한 이름의 {ONE}%⁠는 한 번만 나왔습니다</h1>
<p class="lead">질문 {len(Q)}개에 AI가 낸 답 {answers:,}개를 세었습니다. 질문마다 나온 이름을 모두 더하면 {names:,}개인데, 그중 {once:,}개({ONE}%)는 네 주 동안 단 한 번만 나왔습니다.</p>
<p>같은 AI에게 한 주 뒤에 같은 질문을 하면, 앞에서 말한 이름의 {pct(allp)}%가 다시 나왔습니다. 나머지는 다른 이름으로 바뀌거나 사라졌습니다.</p>
<section><h2>대답이 가장 많이 바뀐 분야</h2><p>이 분야의 추천을 한 번만 받고 정했다면, 다른 날에는 다른 곳을 추천받았을 가능성이 큽니다.</p><ul class="qs">{fmt(low)}</ul></section>
<section><h2>대답이 덜 바뀐 분야</h2><p>널리 알려진 이름이 많은 분야에서는 같은 이름이 되풀이됩니다. 자주 나온다고 해서 나에게 맞는다는 뜻은 아닙니다.</p><ul class="qs">{fmt(high)}</ul></section>
<section><h2>이름을 말하지 않은 답</h2><p>답 {answers:,}개 가운데 {none:,}개는 업체 이름을 하나도 말하지 않고 고르는 방법만 설명했습니다.</p></section>
<p class="fine">{day(latest)} 주까지 네 번의 주간 측정, 분야 {len(cats)}개 기준</p>"""
page("findings/", f"AI 추천의 {ONE}%는 한 번만 나왔습니다 | 두 번째 대답", f"질문 {len(Q)}개, 답 {answers:,}개를 세어 보니 한 번만 나온 이름이 {ONE}%였습니다. 대답이 가장 많이 바뀐 분야를 확인하세요.", body, og="findings")

body = f"""<h1>이렇게 셉니다</h1>
<p class="lead">GenRank.com은 매주 여러 AI에게 같은 질문을 던지고 답을 공개합니다. 이 작품은 최근 네 주의 답을 받아, 이름마다 몇 개의 답에 나왔는지 셉니다.</p>
<h3>받은 답에서 이름을 찾는 방법</h3><p>붙여 넣은 글에서 띄어쓰기와 괄호를 지운 뒤, 네 주 동안 나온 이름과 맞추어 봅니다. 번호나 글머리표로 시작하는 줄에 있지만 한 번도 나오지 않은 이름은 0번으로 셉니다. 이 과정은 모두 브라우저 안에서 일어납니다.</p>
<h3>한 주 뒤에 다시 나온 비율</h3><p>같은 AI가 이어진 두 주에 낸 답을 짝지어, 앞 주에 말한 이름 가운데 뒤 주에도 나온 이름의 비율을 구합니다. AI의 모델이 바뀐 주는 짝에서 뺍니다.</p>
<h3>알 수 없는 것</h3><p>많이 나온 이름이 더 좋은 곳인지는 알 수 없습니다. 답이 바뀐 까닭이 우연인지, AI가 읽은 페이지가 바뀌어서인지도 구별하지 못합니다. 질문을 다르게 쓰면 결과도 달라질 수 있습니다. 같은 곳이라도 AI가 표기를 다르게 써서 GenRank.com에 다른 이름으로 기록되면 따로 셉니다.</p>
<h3>참고한 연구</h3><p>같은 질문을 되풀이해 AI의 브랜드 추천이 얼마나 흔들리는지 재는 방법은 <a href="https://arxiv.org/abs/2609.04047">Żatuchin(2026)</a>에서 다룹니다. 이 논문은 아직 동료심사를 거치지 않은 원고입니다.</p>
<h3>갱신과 출처</h3><p>측정값의 출처는 <a href="https://www.genrank.com/ko-kr">GenRank.com</a>입니다. 새 주의 측정이 끝나면 서버가 한 번만 받아 저장하고, 화면은 저장된 값을 씁니다. 코드는 <a href="https://github.com/y1208kr/second-answer">GitHub</a>에 있습니다.</p>
<h3>만든 방법</h3><p>코드와 문구를 만들 때 Claude를 썼습니다. 글꼴은 함렛과 IBM Plex Sans KR입니다.</p>"""
page("about/", "세는 방법과 한계 | 두 번째 대답", "AI가 추천한 이름이 다시 나온 횟수를 어떻게 세는지, 무엇은 알 수 없는지 설명합니다.", body)

# 첫 화면
opts = "".join(f'<optgroup label="{e(c["name"])}">' + "".join(f'<option value="q/{s}">{e(Q[s]["text"])}</option>' for s in c["questions"]) + "</optgroup>" for c in cats)
nk = lambda n: re.sub(r"[\s·.,'\"’“”\-_/&]", "", re.sub(r"\([^)]*\)", "", n.lower()))
json.dump({s: sorted({k for _, n in q["names"] if len(k := nk(n)) > 1}) for s, q in Q.items()}, open(f"{OUT}/names.json", "w"), ensure_ascii=False, separators=(",", ":"))
ex = Q[cfg["example"]]
exr = "".join(f'<li><div class="name">{ent(*ex["names"][i])}</div><div class="marks">{marks(n)}</div><div class="cnt">{len(ex["answers"])}번 중 {n}번</div></li>' for i, n in [ex["count"].most_common()[k] for k in (0, 1, 3, 7)] + [ex["count"].most_common()[-1]])
body = f"""<h1>AI가 추천한 그곳, 다시 물어도 나올까요?</h1>
<p class="lead">계약하기 전에 받은 답을 붙여 넣으세요. 여러 AI에게 다시 물은 답과 대조해, 이름마다 몇 번 다시 나왔는지 세어 드립니다.</p>
<form id="start"><label for="pick">AI에게 물은 것과 가장 가까운 질문</label><select id="pick">{opts}</select>
<label for="answer">받은 답</label><textarea id="answer" placeholder="AI의 답을 그대로 붙여 넣거나, 추천받은 이름을 한 줄에 하나씩 적어 주세요."></textarea><p class="fine" id="guess" role="status"></p>
<div class="acts"><button class="go">다시 물어보기</button><button type="button" class="alt" id="sample">받은 답이 없으면 실제 답 하나로 해 보기</button></div>
<p class="fine">붙여 넣은 글은 이 브라우저 밖으로 나가지 않습니다.</p></form>
<section><h2>&ldquo;{e(ex['text'])}&rdquo;</h2><p>이 질문을 네 주 동안 {len(ex['models'])}종의 AI에게 다시 물었더니 이름 {len(ex['names'])}개가 나왔습니다. 아래는 그중 다섯 개입니다.</p><ul class="tally">{exr}</ul>
<p class="fine" style="margin-top:14px">붉은 획 하나가 답 하나입니다. {day(ex['weeks'][0])} 주까지의 측정입니다.</p><p><a href="q/{ex['slug']}/">이 질문의 답 {len(ex['answers'])}개 모두 보기</a></p></section>
<section><h2>질문 {len(Q)}개를 세어 보니</h2><p>네 주 동안 나온 이름의 {ONE}%는 단 한 번만 나왔습니다. <a href="findings/">어떤 분야의 대답이 가장 많이 바뀌었는지 보기</a></p></section>"""
page("", "AI가 추천한 그곳, 다시 물어도 나올까요? | 두 번째 대답", "AI에게 받은 추천을 붙여 넣으면 여러 AI에게 다시 물은 답과 대조해, 이름마다 몇 번 다시 나왔는지 바를 정 자로 세어 드립니다.", body,
     ld={"@context": "https://schema.org", "@type": "WebApplication", "name": "두 번째 대답", "url": f"{BASE}/", "inLanguage": "ko", "applicationCategory": "UtilitiesApplication", "offers": {"@type": "Offer", "price": "0", "priceCurrency": "KRW"}})

open(f"{OUT}/sitemap.xml", "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(f"<url><loc>{e(quote(u, safe=':/'))}</loc><lastmod>{latest}</lastmod></url>" for u in PAGES) + "\n</urlset>\n")
open(f"{OUT}/robots.txt", "w").write(f"User-agent: *\nAllow: /\nSitemap: {BASE}/sitemap.xml\n")
open(f"{OUT}/.nojekyll", "w").close()
json.dump({"latest": latest, "questions": len(Q), "answers": answers, "names": names, "once": once, "none": none, "week_repeat": allp,
           "categories": {c["name"]: c["pair"] for c in cats},
           "og": [["home", "AI가 추천한 그곳, 다시 물어도 나올까요?", ex["count"].most_common(1)[0][1]], ["findings", f"AI가 말한 이름의 {ONE}%⁠는 한 번만 나왔습니다", 1]]
           + [[f"c-{c['key']}", f"{c['name']}, 다시 물으면 {pct(c['pair'])}%가 그대로", 0] for c in cats]
           + [[f"q-{s}", q["text"], q["count"].most_common(1)[0][1]] for s, q in Q.items()]}, open(f"{OUT}/../stats.json", "w"), ensure_ascii=False, indent=1)
print(len(PAGES), "pages", len(Q), "questions", latest, "once", ONE, "repeat", pct(allp))
