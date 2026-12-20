# College App Manager

고등학생용 대학 지원 관리 사이트. 설치할 것 없는 순수 HTML/JS.

| 파일 | 하는 일 |
|---|---|
| `index.html` | 화면 전체 + 개인정보 고지 |
| `app.js` | 화면 동작, 브라우저 저장, 백업, AI 평가 요청 |
| `logic.js` | 계산만 (Reach/Target/Safety 분류, D-day, 백업 파일 검사) |
| `schools.json` | 학교 자료 (출처·연도 포함) |
| `worker/` | AI 평가 서버 (Cloudflare Worker), 채점 기준표 `rubric.md` |
| `check.mjs` | 자가 검사: `node check.mjs` |
| `recommendation-demo.html` | 맞춤 대학 찾기. 추천은 `recommend.js`(계산)와 `recommend.json`(IPEDS 2023-24 전공별 학사 졸업생·학부생 수·소재지·타주 학비+기숙사비)로 실제 학교를 고른다. 성적을 넣으면(내 노트 성적을 미리 채움) Reach/Target/Safety로 나누고, 적합도·합격 가능성·비용·유학생 장학금(필요하다고 체크했을 때)으로 종합평가(`overall`)를 낸다. 유학생 장학금은 `schools.json` aid 우선, 없으면 `research/intl-aid-cds-h6-2026-12-03.json`(CDS H6, Quadfile 추출, 원문 대조 전). U.S. News 2027 Best Colleges 순위(`research/usnews-best-colleges-2027.json`, U.S. News가 밝힌 IPEDS ID로 맞춤, 2026-12-04 수집)를 표시하고 순위순 정렬을 제공한다. 순위는 U.S. News 저작물이라 출처와 원문 링크를 함께 단다. `recommend.js`·`logic.js`·`recommend.json`·`schools.json`을 고치면 이 페이지의 `?v=` 꼬리표를 함께 올린다 (옛 캐시와 섞이면 페이지가 멈춘다). 에세이·활동·체크리스트 패널은 아직 연습용 |
| `build-recommend.mjs` | `recommend.json` 다시 만들기: IPEDS의 C2024_A·HD2024·DRVEF2023·IC2023_AY CSV를 한 폴더에 풀고 `node build-recommend.mjs <폴더>` |
| `scripts/build-school-pages.mjs` | 검색 유입용 학교별 공개 페이지(`schools/`)와 `sitemap.xml` 생성. `schools.json`을 고친 뒤 `node scripts/build-school-pages.mjs` 다시 실행 |

## 내 컴퓨터에서 보기
```
cd college-app
python3 -m http.server 8000
```
브라우저에서 http://localhost:8000 열기. (파일을 더블클릭하면 안 열려요. 서버가 필요해요.)

## AI 평가 서버 올리기 (한 번만)
1. Anthropic 콘솔(console.anthropic.com) → Billing → **월 지출 한도**를 먼저 건다 (예: $20).
2. Cloudflare 대시보드 → Workers → **workers.dev 주소 이름(서브도메인) 등록**.
3. 터미널에서 (wrangler는 설치 없이 npx로 실행):
   ```
   cd college-app/worker
   npx wrangler login                      # Cloudflare에 로그인된 브라우저 창에서 허락
   npx wrangler kv namespace create LIMITS # 나온 id를 wrangler.toml의 PUT-KV-ID-HERE에 넣기
   npx wrangler secret put ANTHROPIC_API_KEY   # 키는 여기서 직접 입력 (채팅에 붙여 넣지 말 것)
   ```
4. `wrangler.toml`의 `ALLOWED_ORIGIN`을 내 GitHub Pages 주소로 바꾼다 (예: `https://내아이디.github.io`).
5. `npx wrangler deploy` → 나온 주소를 `app.js`의 `WORKER_URL`에 넣는다.

### 학생 노트 서버 저장 (D1, 한 번만)
로그인한 학생의 노트와 카운슬러 공유 사본을 Cloudflare D1에 저장한다 (`worker/store.js`, 표 정의 `worker/schema.sql`).
```
cd college-app/worker
npx wrangler d1 create college-app --location=apac   # 나온 database_id를 wrangler.toml의 PUT-D1-ID-HERE에 넣기
npx wrangler d1 execute college-app --remote --file=schema.sql
npx wrangler deploy
```
- 무료 요금제 D1 한도(하루 쓰기 10만 행 등)를 넘으면 그날 저장이 실패한다. 사이트는 마지막 수정 15초 뒤에 묶어서 저장하고, 계정당 하루 3,000번(`PUTS_DAILY`)까지만 받는다.
- 서버 로그는 꺼져 있다(`observability`). 학생 글은 오류 응답에도 넣지 않는다.
- 예전 Drive 동기화 사용자는 같은 브라우저에서 로그인하면 이 기기 자료가 서버로 올라간다. 다른 기기에만 자료가 있으면 '백업' → '드라이브에서 가져오기'로 한 번 가져온다.
- 약관 버전(`TERMS_VERSION` 2026-12-01)이 바뀌어 기존 이용자는 다음 방문 때 다시 동의한다.

하루 제한: Google 로그인 계정당 10회, IP당 60회(학교 와이파이 공유 대비, 계정 여러 개 남용 방지), 전체 300회 (`worker/index.js` 맨 위에서 바꿈). 에세이 1편 약 $0.02.

### AI는 Google 로그인한 사람만
- 사이트는 AI 보내기 창에서 'Sign in with Google' 버튼으로 ID 토큰(JWT)을 받아 `Authorization: Bearer`로 보낸다. 토큰은 메모리에만 있고 1시간 유효. Drive 백업용 access token과는 별개다.
- Worker는 의존성 없이 Web Crypto로 Google 키 목록(`https://www.googleapis.com/oauth2/v3/certs`, cache-control 만큼 캐시)으로 RS256 서명, `iss`, `aud`(= `wrangler.toml`의 `GOOGLE_CLIENT_ID`), `exp`를 확인하고 `sub`의 해시(날짜 포함)만 횟수 키로 쓴다. 이메일·이름은 저장·로그하지 않는다.
- 로그인 안 한 요청은 401 `code: "login_required"`로 거부(Claude 호출·횟수 차감 없음). 성공·실패 응답에 `remaining`(오늘 남은 계정 횟수)을 넣고, 사이트는 보내기 창에 표시한다.
- Google Cloud Console → API 및 서비스 → 사용자 인증 정보 → 이 OAuth 클라이언트(웹)의 '승인된 JavaScript 원본'에 `http://localhost:8000`, `http://localhost`, `https://college-manager-app.vercel.app`(옛 주소 `https://happydohyun08-arch.github.io`도 병행)가 있어야 한다 (GIS 버튼은 `http://localhost`도 함께 요구). 리디렉션 URI는 필요 없다. 동의 화면이 '테스트' 상태면 테스트 사용자만 로그인되므로 공개 전 '프로덕션'으로 게시한다 (openid/email/profile만 쓰면 검수 불필요, drive.appdata는 민감하지 않은 범위).
- 약관(`TERMS_VERSION` 2026-11-11)이 바뀌어 기존 이용자는 다음 방문 때 시작 페이지에서 다시 동의한다 (자료는 그대로).

## GitHub Pages에 올리기
새 GitHub 저장소에 `college-app` 안의 파일을 올리고 → Settings → Pages → Branch `main` / root.
`worker/` 폴더는 올라가도 되지만 비밀키는 들어 있지 않다 (키는 Cloudflare에만 있음).

## 학교 자료 넣기
`schools.json`의 각 학교에 Common Data Set(CDS)에서 찾은 값을 넣는다.
- `admit_rate`: C1 (합격자 수 ÷ 지원자 수), 예: 0.054
- `sat25`/`sat75`: C9 SAT 총점(Composite) 25th / 75th percentile
- `act25`/`act75`: C9 ACT Composite 25th / 75th
- `gpa_avg`: C12 평균 고교 GPA
- `year`: 예 "CDS 2024-25", `source`: CDS 파일 주소
값을 넣으면 `source`와 `year`도 꼭 넣는다 (`node check.mjs`가 검사함).

## 처음 공개 전에 할 일
- 개인정보 문의처: collegeappnotebook@gmail.com (`i18n.js`의 `contact_value`).

## 채점 보정 검사 (calibrate.mjs)
품질을 미리 아는 연습용 에세이 15편(직접 쓴 가짜 글: 강/중/약 personal, 일반·구체 why us, 전공 동기, 짧은 답, 이력서 나열, 사전 단어, 주입 시도, 그리고 v8에서 더한 강·약 공동체, 다른 학교 이름, 자기소개 재활용, 만든 것 설명)을 배포된 Worker로 보내 점수·유형·경고 신호가 기대 범위에 드는지, 인용과 line_notes 인용이 원문에 있는지 확인합니다.
`worker/rubric.md`를 고치면: `cd worker && npx wrangler deploy` → `cd .. && node calibrate.mjs 1 <id들>` (15편은 계정당 하루 10회 제한을 넘으므로 이틀에 나눈다). Google ID 토큰이 필요하다: 사이트에서 AI를 한 번 쓴 뒤 개발자 도구 Network 탭의 Worker 요청에서 Authorization 헤더 토큰을 복사해 `GOOGLE_ID_TOKEN=<토큰> node calibrate.mjs`.
일부만: `node calibrate.mjs 1 strong-why-us,thesaurus`. 흔들림을 보려면 `node calibrate.mjs 2 <id들>` (id 수 x 2회 호출, 하루 10회 안에서).
채점 근거 조사: `research/essay-patterns-2026-11-11.md` (공개 합격 에세이·사정관 해설 패턴, 원문은 복사하지 않음), Supplement 유형별 기준: `research/essay-patterns-2026-12-01-supplements.md`.

## CDS 일괄 조사 (2026-12-02)

CDS 값이 없던 선별 학교 1,527곳을 조사했습니다. 2024-25 이후 CDS를 찾아 값을 뽑은 곳은 441곳이고, 그중 193곳을 `schools.json`에 반영했습니다(CDS 행 합계 315개).
- 반영 기준: C1 지원·합격 수가 학교 원문에서 직접 뽑은 값과 Quadfile(https://www.quadfile.org, CC BY 4.0) 추출값이 같을 때. 학교가 직접 올린 파일만 쓰고(Google Drive 사본, 만료되는 Box·SharePoint 링크 제외), 분교 캠퍼스 행은 범위 확인 전까지 반영하지 않습니다.
- SAT·ACT·GPA·등록자 수도 두 추출값이 같을 때만 바꿨습니다. 아니면 기존 IPEDS 값을 두고 `note`에 적었습니다. GPA를 확인하지 못한 행은 `gpa_status=review_pending`입니다.
- `research/cds-evidence-2026-12-02.json`: 반영한 193곳의 변경 전 값, 원문 URL·연도·위치, 반영 값, 항목별 검증 상태.
- `research/cds-candidates-2026-12-02.json`: 값을 뽑은 441곳 전체(`applied`로 반영 여부 표시). `research/cds-review-2026-12-02.json`: 값 불일치·이상값·캠퍼스 범위 확인 목록. `research/cds-coverage-2026-12-02.json`: 1,527곳의 조사 결과(찾지 못함, 2023-24 이전만 있음 등).

## CDS 원문 재확인 (2026-12-10)

2026-12-02 후보 441곳과 H6(Quadfile) 파일의 값을 학교 서버에 올라간 CDS 원문(PDF 양식 칸 이름 또는 C1·C9·C12·H6 쪽, XLSX 시트)에서 다시 찾아, 찾은 값만 반영했습니다.
- `research/cds-evidence-2026-12-10.json`: 새 CDS 행 69곳 + 12-02 행 94곳의 SAT·ACT·GPA·등록자 보강. 원문 URL·연도·위치(쪽/시트/양식 칸), 변경 전·후 값.
- `research/intl-aid-evidence-2026-12-10.json`: aid 블록이 없던 101곳에 유학생 장학금(H6 유무·인원·평균)만 넣은 근거. 나머지 aid 항목은 비워 둡니다.
- `research/c7-factors-2026-12-10.json`: C7 전형 요소 중요도(양식 칸에서 읽은 곳만, 화면 미사용). 반영 행의 C7은 cds-evidence 쪽 `c7`에 있습니다.
- `research/review-2026-12-10.json`: 확인 필요 목록(원문 불일치, 원문에서 못 찾음, 분교 범위, 학교 서버 원문 아님, 내려받기 실패).

## CDS 조사 현황 (2026-11-11)

전체 2,370개 대학 중 CDS 자료를 반영한 행은 61개입니다. 전체 조사 완료를 뜻하지 않습니다.
이번에는 Columbia, Johns Hopkins, Princeton, Florida, Emory, Tufts, Boston College 7곳의 C1·C9를 갱신했습니다. 평균 GPA는 JHU·Princeton·Florida·Emory에서 확인했습니다. Columbia·Boston College의 C12는 공란이고, Tufts의 GPA는 PDF 폼 재확인 대기입니다.
후속 조사에서 Caltech, NYU, Stanford, UC Berkeley, UCLA, Chicago, Penn, Brown 8곳의 CDS 2025-26 C1·C9를 반영했습니다(`research/cds-evidence-2026-11-11-followup.json`). Brown은 Tableau 'C - Admissions' 탭 기준이며 GPA를 수집하지 않아 `gpa_status=not_reported`입니다. Chicago의 GPA는 재확인 대기입니다.

- `research/cds-evidence-2026-11-11.json`: 변경 전 값, 원문 URL·연도·페이지, 검증한 값.
- `research/cds-followup.json`: CDS를 쓰지 않은 Purdue(Main Campus) 1곳. CDS가 West Lafayette·Indianapolis·Polytechnic Statewide 합산이라서입니다. 대신 Purdue Data Digest의 West Lafayette 캠퍼스 Fall 2026 지원·합격·등록(75,901/40,273/10,173)을 반영했습니다. 캠퍼스 단위 SAT/ACT 범위는 공개되지 않아 비워 두었습니다. 접근 실패를 미공개로 판단하지 않습니다.
- `research/data-coverage.json`: 전체 대학의 조사 상태와 빈 항목. `node audit-data.mjs`로 다시 만듭니다.
- `node check.mjs`: 지원자·합격자·등록자 관계, 합격률 계산, 근거 기록 일치 검사.

`gpa_status`는 `reported`(확인), `not_reported`(원문 공란), `review_pending`(재확인 필요)을 구분합니다. 기존 행에 이 상태가 없으면 새 조사에서 확인한 것으로 간주하지 않습니다. GPA 공란은 0이 아니며, `logic.js`의 참고용 추정값은 학교가 발표한 값이 아닙니다. 시험 점수는 C9 총점의 25·75백분위입니다. 등록 학생 자료로, 합격선이 아닙니다.

GPA 분류: 학교 평균보다 0.15 넘게 낮으면 '낮음'(Reach)입니다. 추정 평균을 쓰거나 합격률 50% 이상인 학교는 0.3까지 '조금 낮음'(Target)으로 봅니다. 합격률 구간의 추정 평균은 CDS 평균 GPA가 10곳(`GPA_MIN_N`) 이상인 구간에서만 그 중앙값을 쓰고, 나머지 구간은 고정 대략값을 씁니다. 몇 곳뿐인 중앙값은 학교 하나만 바뀌어도 수백 곳의 분류를 뒤집기 때문입니다.

### UC 입학 정책 및 프로필 보완

UC 9개 캠퍼스는 공식 정책에 따라 `test_policy=not_considered`를 기록하며, 분류 계산에서 실제·추정 SAT/ACT를 모두 제외합니다. 시험 점수만 입력하면 GPA 입력을 안내합니다. GPA 추정값을 사용하는 경우 기존 추정 안내는 유지합니다.

UCLA Fall 2025 및 Berkeley Fall 2026 입학처 프로필도 반영했습니다. Berkeley는 2026년 8월 잠정 집계입니다. 합격자 GPA 중간 50%를 등록자 평균 GPA로 대체하지 않았습니다. 이 두 행은 CDS 확인 수에 포함하지 않습니다. Purdue Main Campus 행도 같은 파일에 근거를 둡니다(Data Digest, West Lafayette만). 근거는 `research/admissions-evidence-2026-11-11.json`에 있습니다.

## 대학 분야별 필터

학교 유형과 별도로 예술·디자인, 공학, 음악, 연극·무용·공연, 영화·영상, 건축, 컴퓨터·IT, 자연과학·수학, 경영·경제, 인문·사회 10개 분야를 필터링합니다. 복수 분야를 허용하며 지역·유형·내 분류·검색과 함께 적용됩니다.

`schools.json`의 `fields`, `fields_sources`, `fields_checked`에 공식 프로그램 근거를 기록합니다. 현재 16개 대학을 확인했습니다. 화면에 확인 수와 미조사 상태를 표시합니다. 빈 분야 목록이나 빠진 태그는 해당 전공이 없다는 뜻이 아니며, 미조사 학교를 학교 이름만으로 추정 분류하지 않습니다.
