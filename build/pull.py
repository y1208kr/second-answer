#!/usr/bin/env python3
"""서버 함수에서 질문마다 최근 네 주의 답을 받아 data/weeks에 저장한다.

사용법: python3 build/pull.py <data 폴더> [질문 사이 쉬는 초]
저장소가 비어 있는 첫 실행에는 질문마다 API를 네 번 부르므로 9초로 둔다.
서버 함수가 GenRank.com API를 대신 부르므로 이 스크립트에는 키가 필요 없다.
"""
import json, os, sys, time, urllib.error, urllib.request

data = sys.argv[1]
rest = float(sys.argv[2]) if len(sys.argv) > 2 else 2.2
cfg = json.load(open(f"{data}/questions.json"))
os.makedirs(f"{data}/weeks", exist_ok=True)
ok = bad = 0
for c in cfg["categories"]:
    for s in c["questions"]:
        req = urllib.request.Request(f"{cfg['api']}?q={s}", headers={"Authorization": f"Bearer {cfg['anon']}"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                body = json.load(r)
            json.dump(body, open(f"{data}/weeks/{s}.json", "w"), ensure_ascii=False, separators=(",", ":"))
            ok += 1
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as x:
            bad += 1  # 지난주에 저장한 파일을 그대로 쓴다
            print("받지 못함", s, x, file=sys.stderr)
        time.sleep(rest)  # GenRank.com의 분당 30회 한도를 지킨다
print(ok, "개를 받았고", bad, "개를 받지 못했습니다.")
sys.exit(1 if ok < bad else 0)
