# 두 번째 대답

AI가 추천한 병원과 요양원이 정확히 어디에 있는 곳인지 정부 자료에서 찾아 주는 웹 앱입니다.
AI에게 받은 답을 붙여 넣으면 추천받은 이름마다 주소, 전화번호, 전문의, 평가등급을 보여 줍니다.
같은 이름을 쓰는 곳이 여러 군데라면 지역과 주소를 보고 고를 수 있습니다.
좋은 곳인지 판정하는 앱은 아닙니다.

- 주소: https://y1208kr.github.io/second-answer/
- 시연 영상: https://www.youtube.com/watch?v=BN1pvlCTKnA (AI의 답에 같은 이름이 몇 번 나왔는지 세는 기능을 보여 줍니다)
- 자료: [GenRank.com](https://www.genrank.com/ko-kr), 건강보험심사평가원, 국민건강보험공단

| 휴대폰 첫 화면 | 찾은 결과 | 통계 |
|---|---|---|
| ![첫 화면](media/screen-home.jpg) | ![결과 화면](media/screen-result.jpg) | ![통계 화면](media/screen-findings.jpg) |

## 왜 만들었나

부모님이 다닐 병원이나 요양원을 AI에게 물어보면 AI는 이름만 말할 때가 많습니다.
그런데 같은 이름을 쓰는 곳이 여러 군데라면 이름만으로는 어디인지 알 수 없습니다.

GenRank.com에 있는 AI의 답 4주 치에서 병원, 치과, 요양원 이름 1,034개를 뽑아 정부 자료와 맞춰 봤습니다.
이름이 바로 맞은 760개 가운데 151개는 같은 이름이 두 곳 이상이었습니다.
우리치과의원은 72곳, 서울정형외과의원은 45곳이 나왔습니다.

## 쓰는 방법

1. AI에게 받은 답을 그대로 붙여 넣습니다.
2. 앱이 답에서 병원과 요양원 이름을 뽑아 정부 자료에서 찾습니다.
   - 한 곳이면 주소, 전문의, 진료 시간, 평가등급을 바로 보여 줍니다.
   - 여러 곳이면 지역과 주소를 고르게 합니다.
   - 찾지 못하면 AI에게 정식 이름과 주소를 다시 물어보라고 안내합니다.
3. 전화하거나, 지도에서 보거나, 내 목록에 저장합니다.
   - 저장한 목록은 가족에게 보낼 글로 복사할 수 있습니다.
   - 매주 다시 열면 AI가 이번 주에도 그 이름을 말했는지 볼 수 있습니다.
4. AI가 다시 물어도 같은 곳을 말하는지 궁금하면, 여러 AI가 4주 동안 낸 답에 그 이름이 몇 번 나왔는지 봅니다.
   - 노무사, 이사 업체, 산후조리원처럼 정부 자료에 없는 분야는 이 횟수만 볼 수 있습니다.

붙여 넣은 글은 서버로 보내지 않습니다.  
이름을 찾고 세는 일은 모두 브라우저에서 하며, 코드는 `site/check.js`, `site/match.js`, `site/app.js`에 있습니다.

## 화면을 만든 기준

- 휴대폰에서 먼저 쓰는 화면으로 만들었습니다.
  제목 바로 아래에 입력란과 버튼이 있고, 그 아래에 실제 결과 예시가 보입니다.
- 폭 320px과 390px에서 가로로 넘치는 곳이 없는지 시험했습니다.
- 제목은 함렛, 본문은 IBM Plex Sans KR로 썼습니다.
  카드나 그라데이션은 쓰지 않고 선과 여백으로 항목을 구분했습니다.
- 붉은색은 숫자와 버튼에 썼습니다.
- 이름을 찾지 못했을 때, 답이 늦을 때, 자료를 불러오지 못했을 때 할 일을 화면에서 알려 줍니다.

## 정부 자료

| 자료 | 시점 | 이용 조건 |
|---|---|---|
| [건강보험심사평가원_전국 병의원 및 약국 현황](https://www.data.go.kr/data/15051059/fileData.do) | 2026년 9월 | 공공누리 제1유형 (출처표시) |
| [국민건강보험공단_장기요양기관 평가 결과](https://www.data.go.kr/data/15104801/fileData.do) | 2026년 6월 | 이용허락범위 제한 없음 |

`build/registry.py`가 원본을 이름별 조각 파일로 줄여 `site/r/`에 넣습니다.  
브라우저는 필요한 조각만 내려받습니다.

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
# 정부 자료와 맞추기 (원본을 새로 받았을 때는 registry.py를 먼저 실행)
python3 build/registry.py <원본 폴더>
node build/stats.js data build/match.json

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

- 이름이 같다고 해서 AI가 말한 바로 그곳이라고 단정할 수는 없습니다.
- 정부 자료가 나온 뒤에 옮기거나 문을 닫은 곳은 정보가 다를 수 있습니다.
- 찾지 못한 이름이 실제로 없는 곳이라는 뜻은 아닙니다.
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
정부 자료는 위 표의 이용 조건을 따릅니다.
