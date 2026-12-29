# 두 번째 대답

AI에게 받은 추천을 붙여 넣으면, 여러 AI에게 같은 질문을 다시 물은 답과 대조해 이름마다 몇 번 다시 나왔는지 바를 정(正) 자로 세어 주는 웹 앱입니다.

- 주소: https://y1208kr.github.io/second-answer/
- 자료 출처: [GenRank.com](https://www.genrank.com/ko-kr)

![첫 화면](media/screen-home.jpg)

## 왜 만들었나

요양원, 산후조리원, 노무사, 이사 업체처럼 한 번 정하면 되돌리기 어려운 선택을 AI에게 묻는 사람이 많습니다.
사람은 답을 한 번 받고 정하지만, 같은 질문을 다시 하면 AI는 다른 이름을 말하곤 합니다.
받은 답이 우연히 나온 답인지 확인하려면 같은 질문을 여러 번 다시 물어야 하는데, 이 앱이 그 일을 대신합니다.

## 쓰는 방법

1. AI에게 받은 답을 그대로 붙여 넣습니다.
   - 답에 든 이름을 보고 가장 가까운 질문을 골라 줍니다.
2. 앱이 최근 네 주 동안 여러 AI가 낸 답을 하나씩 넘기며 이름마다 획을 긋습니다.
3. 한 번도 나오지 않은 이름과, 받은 답에는 없지만 여러 번 나온 이름을 확인합니다.
4. 분야별 공식 조회처에서 업체를 확인하고, 결과를 복사하거나 다음 측정 날을 달력에 넣습니다.

붙여 넣은 글은 브라우저 밖으로 나가지 않습니다.  
이름을 맞추는 계산은 모두 `site/app.js`에서 일어납니다.

## 구조

```
브라우저 (GitHub Pages의 정적 HTML)
   |  GET ?q=<질문>
서버 함수 (server/index.ts, Supabase Edge Function)
   |  저장된 주는 데이터베이스에서 읽고, 없는 주만 한 번 요청
GenRank.com API v2
```

- API 키는 서버 함수의 비밀값(`GENRANK_API_KEY`)에만 있습니다.
  - 화면과 저장소에는 키가 없습니다.
  - `data/questions.json`에 든 `anon` 값은 공개해도 되는 Supabase 익명 키이며, 앱의 표는 이 키로 읽을 수 없습니다.
- 한 질문의 한 주 답은 한 번만 받아 저장합니다.
  - 새 측정이 나오지 않았으면 한 시간에 한 번만 다시 확인합니다.
- 월요일마다 GitHub Actions가 페이지를 다시 만들어, 내용이 첫 HTML에 들어 있습니다.
- API가 응답하지 않으면 저장해 둔 주의 답으로 세고, 그 사실을 화면에 적습니다.

## 쓴 GenRank.com API

| 경로 | 쓰는 곳 |
|---|---|
| `GET /api/v2/categories` | 분야를 고를 때 |
| `GET /api/v2/categories/{key}/questions` | 분야마다 질문을 고를 때 |
| `GET /api/v2/questions/{slug}/results?week=` | AI가 실제로 낸 답, 말한 이름, 참고한 페이지 |

모든 요청에 `language=ko`를 넣습니다.

## 실행

```bash
# 페이지 만들기 (저장된 자료로)
python3 build/build.py data docs https://y1208kr.github.io/second-answer
python3 -m http.server -d docs

# 새 주의 답 받기
python3 build/pull.py data
```

서버 함수를 직접 띄우려면 `server/schema.sql`을 실행하고, `GENRANK_API_KEY`를 비밀값으로 넣은 뒤 `server/index.ts`를 배포합니다.  
`data/questions.json`의 `api`와 `anon`을 자신의 값으로 바꿉니다.

## 한계

- 많이 나온 이름이 더 좋은 곳이라는 뜻은 아닙니다.
- 답이 바뀐 까닭이 우연인지, AI가 읽은 페이지가 바뀌어서인지는 구별하지 못합니다.
- 질문을 다르게 쓰면 결과도 달라질 수 있습니다.
- 같은 곳이라도 GenRank.com에 다른 이름으로 기록되면 따로 셉니다.

## 만든 방법

코드와 문구를 만들 때 Claude를 썼습니다.
글꼴은 [함렛](https://fonts.google.com/specimen/Hahmlet)과 [IBM Plex Sans KR](https://fonts.google.com/specimen/IBM+Plex+Sans+KR)이고, 둘 다 SIL Open Font License 1.1로 배포됩니다.
코드는 MIT 라이선스입니다.  
GenRank.com에서 받은 자료의 권리는 GenRank.com에 있습니다.
