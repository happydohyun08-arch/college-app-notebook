# 에세이 학습 2026-12-22 (Duke · Wake Forest · Northwestern · Tufts · Cornell)

확인 날짜: 2026-12-22. 원문은 옮기지 않고 구조·패턴과 20단어 이하 인용만 적는다.

## 읽은 자료 (공식 입학처 6편)

| # | 출처 | 종류 | 핵심 |
|---|---|---|---|
| 1 | Duke, First-Year Applicants — https://admissions.duke.edu/first-year-applicants/ | 2026-27 요강 | Why Duke 250단어, Communities 250단어(공동체가 나를 어떻게 만들었나·무엇이 나를 구별하나·Duke에 무엇을 가져오나), 선택 1편(관점·의견 차이·신나는 것). 활동은 "sustained commitment rather than a long list" |
| 2 | Wake Forest, A Message for Rising Seniors (2025-06-18) — https://admissions.wfu.edu/2025/06/a-message-for-rising-seniors-co2030/ | 질문 공지 | 목록형 질문: 흥미로웠던 책 5권(제목당 150자), Top Ten List(주제 자유, 줄당 100자). 지적 호기심 150단어, Maya Angelou 인용 300단어 |
| 3 | Northwestern, Writing Supplements FAQ — https://admissions.northwestern.edu/faqs/writing-supplements/ | 공식 FAQ | 2026-27 PS 선택, 필수 짧은 답 1개 + 선택 0–2개(개수로 가산 없음). 다른 학교용 글 재활용을 공식 허용: "we want applicants to feel free to repurpose essays" |
| 4 | Tufts, "Womp womp" moments (Inside Admissions, 8월 3일, 연도 미표시) — https://admissions.tufts.edu/blogs/inside-admissions/post/womp-womp-moments-in-college-admissions-2/ | 사정관 블로그 | 가장 큰 실수는 Why Tufts에 다른 학교 이름. PS 문단을 복사해 붙이는 것은 가장 반응 없는 방식. 작은 문법 실수로 떨어뜨리지 않음 |
| 5 | Tufts, 5 Essay Writing Tips to Get You Through December (Sean Ashburn, 11월 30일) — https://admissions.tufts.edu/blogs/inside-admissions/post/5-essay-writing-tips-to-get-you-through-december/ | 사정관 블로그 | 에세이 묶음 전체에서 주제가 겹치지 않게, 주제를 좁혀 "letting the micro inform the macro", 피드백은 2–3명(잘 쓰는 사람 1 + 나를 아는 사람 1) |
| 6 | Cornell, Receiving Help with Your Application — https://admissions.cornell.edu/policies/receiving-help-with-your-application | 공식 정책 | AI로 개요·초안·작성·**번역** 금지, 타인이 주제를 골라 주거나 다시 써 주기 금지, 온라인 템플릿 금지. 브레인스토밍·피드백·문법 점검은 허용 |

못 읽은 자료: Michigan 입학처 블로그 2편(Cloudflare 봇 차단, 우회하지 않음). 검색 요약상 "community 목록부터 적고 하나 고르기", "다른 사람에게 해당되지 않을 이야기" 조언이 있으나 원문 미확인이라 기준에 넣지 않음. 보조 참고: Duke Fuqua(대학원) "25 Random Things" 안내 — 목록형은 이력서 반복 금지·구체적으로(학부가 아니라 보조로만).

## 발견한 패턴

1. **목록형 질문은 따로 판정해야 한다** — Wake Forest(책 5권, Top Ten)처럼 줄당 글자 제한이 있는 칸은 장면·성찰이 들어갈 자리가 없다. 기존 rubric은 `other`에서 이 유형을 다루지 않아 문장형 기준으로 깎일 위험이 있었음 → 항목별 구체성, 항목 간 다양성, 이력서 반복 금지, 주제 선택에서 들리는 목소리로 본다.
2. **재활용은 죄가 아니고, 덜 고친 것이 문제다** — Northwestern은 재활용을 공식 허용, Tufts는 다른 학교 이름이 남은 것과 PS 문단 통째 붙이기를 최악으로 꼽음. 판정 축은 "재사용했나"가 아니라 "이 학교·이 질문에 맞게 고쳤나".
3. **에세이는 한 묶음으로 읽힌다** — Tufts: 에세이마다 다른 면을 보여 주고 같은 주제 반복을 피한다. 사이트 채점은 글 한 편만 받으므로 기준표에 넣지 않고, 개인 첨삭에서 PS·Supplement를 같이 볼 때 쓴다.
4. **Community 질문은 세 갈래를 묻는다** — Duke는 형성(어떻게 만들었나)·구별(무엇이 나를 다르게 하나)·기여(무엇을 가져오나)를 한 질문에 묶는다. 기존 prompt_parts 판정으로 이미 잡히므로 rubric 수정 없음, 첨삭 체크로 누적.
5. **국제학생의 AI 번역도 금지 항목** — Cornell 정책은 AI 번역을 명시적으로 금지. 한국어로 쓰고 AI로 옮기는 방식은 정책 위반이 될 수 있어 첨삭 때 안내.

## rubric.md 반영 (v8.5 → v8.6, 로컬만)

- `Supplement 공통`: 다른 학교용 글을 고쳐 쓴 것 자체는 감점하지 않고, 이 학교·질문에 맞게 고쳤는지로만 판정(근거 2·3·4).
- `other`: 목록형 질문 체크포인트 추가 — 범주어만 있는 항목 실패, 항목 간 다른 면, 활동·수상 반복 금지, 구성은 순서·묶음의 의도로만(근거 2).
- `node check.mjs` 통과. 배포는 승인 후.
