# 두 번째 대답

AI가 추천한 업체가 다시 물어도 또 나오는지 확인하는 웹 앱입니다.
AI에게 받은 답을 붙여 넣으면, 여러 AI가 최근 4주 동안 낸 답에 같은 이름이 몇 번 나왔는지 바를 정(正) 자로 세어 줍니다.
좋은 업체인지 판정하는 앱은 아닙니다.
그 이름을 AI가 여러 번 말하는지, 어쩌다 한 번 말했는지를 보여 줍니다.

- 주소: https://y1208kr.github.io/second-answer/
- 시연 영상: https://www.youtube.com/watch?v=BN1pvlCTKnA
- 자료: [GenRank.com](https://www.genrank.com/ko-kr)

![첫 화면](media/screen-home.jpg)

## 왜 만들었나

요즘은 요양원, 산후조리원, 노무사, 이사 업체를 고를 때도 AI에게 물어봅니다.
이런 곳은 한 번 계약하면 바꾸기 어렵습니다.
그런데 AI는 같은 질문을 해도 날마다 다른 이름을 말하곤 합니다.
질문 152개의 답을 세어 보니, 일주일 뒤에도 또 나온 이름은 44%였습니다.

내가 받은 추천이 어쩌다 한 번 나온 이름인지 알아보려면 같은 질문을 여러 번 해 봐야 합니다.
계약을 앞둔 사람이 그 일을 직접 하기는 번거로워서, 이 앱이 대신 세어 주도록 만들었습니다.

## 쓰는 방법

1. AI에게 받은 답을 그대로 붙여 넣습니다.
   - 앱이 답에 나온 이름을 보고 알맞은 질문을 골라 줍니다.
2. 버튼을 누르면 앱이 최근 4주 동안 나온 답을 하나씩 넘기면서, 추천받은 이름이 나올 때마다 획을 긋습니다.
3. 추천받은 이름이 몇 번 나왔는지, 내 답에는 없지만 자주 나온 이름이 있는지 봅니다.
4. 공식 사이트에서 업체를 직접 확인합니다.
   - 결과를 복사해 가족에게 보내거나, 다음 주에 다시 확인할 날을 달력에 저장할 수 있습니다.

붙여 넣은 글은 서버로 보내지 않습니다.  
이름을 찾고 세는 일은 모두 브라우저에서 하며, 코드는 `site/app.js`에 있습니다.

## 구조

```
브라우저 (GitHub Pages의 정적 HTML)
   |  GET ?q=<질문>
서버 함수 (server/index.ts, Supabase Edge Function)
   |  저장해 둔 답은 데이터베이스에서 읽고, 없는 주의 답만 한 번 요청
GenRank.com API v2
```

- API 키는 서버 함수의 비밀값(`GENRANK_API_KEY`)으로만 저장했습니다.
  - 화면과 저장소에는 키가 없습니다.
  - `data/questions.json`에 있는 `anon` 값은 공개해도 되는 Supabase 익명 키입니다.
  - 이 키로는 앱의 표를 읽을 수 없습니다.
- 같은 답을 두 번 요청하지 않도록, 한 번 받은 답은 저장해 둡니다.
  - 이번 주 답이 아직 나오지 않았으면 한 시간에 한 번만 다시 확인합니다.
- 월요일마다 GitHub Actions가 새 답으로 페이지를 다시 만듭니다.
  - 그래서 자바스크립트를 꺼도 내용을 읽을 수 있습니다.
- API가 응답하지 않으면 저장해 둔 답으로 세고, 화면에 그렇게 알립니다.

## 쓴 GenRank.com API

| 경로 | 쓰는 곳 |
|---|---|
| `GET /api/v2/categories` | 다룰 분야를 정할 때 |
| `GET /api/v2/categories/{key}/questions` | 분야마다 질문을 정할 때 |
| `GET /api/v2/questions/{slug}/results?week=` | AI가 낸 답, 답에 나온 이름, AI가 참고한 페이지를 받을 때 |

모든 요청에 `language=ko`를 붙입니다.

## 실행

```bash
# 저장해 둔 자료로 페이지 만들기
python3 build/build.py data docs https://y1208kr.github.io/second-answer
python3 -m http.server -d docs

# 이번 주 답 받기
python3 build/pull.py data
```

서버 함수까지 직접 돌려 보려면 다음 순서로 하면 됩니다.

1. `server/schema.sql`을 실행합니다.
2. `GENRANK_API_KEY`를 비밀값으로 저장합니다.
3. `server/index.ts`를 배포합니다.
4. `data/questions.json`의 `api`와 `anon`을 본인 값으로 바꿉니다.

## 한계

- 자주 나온 이름이 더 좋은 곳이라는 뜻은 아닙니다.
- 답이 왜 바뀌었는지는 알 수 없습니다.
  - 우연일 수도 있고, AI가 읽은 페이지가 바뀌었을 수도 있습니다.
- 질문을 조금 다르게 하면 결과도 달라질 수 있습니다.
- 같은 업체가 GenRank.com에 두 가지 이름으로 올라 있으면 따로 셉니다.

## 만든 방법

코드와 문구는 Claude의 도움을 받아 만들었습니다.  
글꼴은 [함렛](https://fonts.google.com/specimen/Hahmlet)과 [IBM Plex Sans KR](https://fonts.google.com/specimen/IBM+Plex+Sans+KR)을 썼고, 둘 다 SIL Open Font License 1.1을 따릅니다.  
코드는 MIT 라이선스입니다.  
GenRank.com에서 받은 자료의 권리는 GenRank.com에 있습니다.
