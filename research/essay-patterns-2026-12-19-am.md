# 에세이 패턴 학습 2026-12-19 (오전 6시 회차)

확인일: 2026-12-19 06:00 KST. 같은 날 새벽 1시 회차(`essay-patterns-2026-12-19.md`, 사실상 12-18 몫)와 출처·주제가 겹치지 않게 짧은 답 분량, 지적 호기심 글의 깊이, 군더더기를 다룸. 원문 복사 없이 구조·패턴과 15단어 미만 인용만 남김.

## 읽은 자료
| # | 출처 | 날짜 | 핵심 |
|---|---|---|---|
| 1 | Caltech — Essay Writing Advice https://www.admissions.caltech.edu/apply/first-year-applicants/supplemental-application-essays/essay-writing-advice | 날짜 없음(© 2026) | 150–200단어 짧은 질문도 핵심은 호기심의 깊이. "Don't just list the activities you've done!" 튀려고 관심 분야를 바꾸지 말 것. 어린 시절보다 최근 경험. 과정 질문은 실패와 다음에 바꾼 것까지. 기여 질문은 목록이 아니라 why |
| 2 | Yale — Essays https://admissions.yale.edu/essays | 날짜 없음(© 2026) | 주제보다 관점. "a topic or idea that excites you"(200단어)는 고른 학문 분야와 이어서 왜 끌리는지. Short takes는 200자. 분량이 넘치면 믿을 독자와 함께 줄일 곳을 찾기 |
| 3 | Tufts — 500 Words or Less (Jumbo Talk, Inside Admissions) https://admissions.tufts.edu/blogs/jumbo-talk/post/500-words-or-less | Dec 03(연도 표기 없음) | 단어 제한은 목표가 아니라 범위. 50–100단어 Why Tufts는 핵심 생각 두어 문장이면 충분(42단어 예시를 "Less was more"로 소개). 읽은 뒤 한 줄 헤드라인 테스트. 넘치면 개성을 더하지 않는 문단부터 지우기. 유머·특이한 매체 환영 |
| 4 | Hamilton — Tips for a Good College Essay https://hamilton.edu/essays | 날짜 없음(© 2026) | 강한 도입, show not tell, "Trim the fat". 실패·성장은 좋으나 너무 가볍거나 지나치게 사적인 내용은 피하기. "The reason why is that" 같은 군더더기 줄이기 |
| 실패 | Dartmouth — Five Tips for Your Supplemental Essays https://admissions.dartmouth.edu/node/37826 | — | 403으로 못 읽음 |
| 보조 | 상업 컨설팅 글(gradpilot, collegeessayguy, Crimson 등) | — | 검색 결과로만 확인, 기준에는 쓰지 않음 |

## 발견한 패턴
1. **짧은 답은 '꽉 채우기'가 아니다** — Tufts가 42단어 답을 좋은 예로 들고, 단어 제한을 범위로 본다. 기존 rubric은 50단어 이하 글의 구성·성찰 기준만 있고 '분량 미달 감점 금지'는 없었음 → v8.5에 추가. 칸 채우려 붙인 일반론은 약점으로.
2. **지적 호기심 글의 깊이 = 따라간 단계 수** — Caltech가 같은 말을 여러 질문에서 반복(목록 금지, 깊이, why). 기존 why_major는 '수업 밖 행동'과 '관심의 변화'는 보지만, 한 질문을 궁금함 → 해 봄 → 다음 질문으로 이어 간 사슬은 따로 묻지 않았음 → 체크포인트 추가.
3. **군더더기 표현과 개성 없는 문단** — Hamilton(군더더기 표현)과 Tufts(개성을 더하지 않는 문단부터 삭제)가 같은 방향. 단어 제한에 걸린 학생에게 '어디부터 줄일지' 알려 주는 line_notes 근거로 씀 → 흔한 약점 패턴 추가.
- 겹쳐서 넣지 않은 것: Yale '주제보다 관점'(12-19 새벽 '흔한 소재 감점 금지'와 같음), Tufts 헤드라인 테스트(12-19 새벽 '요점 대조' 코칭과 같음), Caltech '최근 경험'(why_major에 이미 있음).

## rubric.md 반영 (v8.4 → v8.5, 로컬만)
- why_major 체크포인트: 깊이는 개수가 아니라 따라간 단계.
- short_answer: 단어 제한 미달 감점 금지, 칸 채우기용 일반론은 약점.
- 흔한 약점 패턴: '군더더기' 추가 → 문장·목소리/구성.
- `node check.mjs` 통과. Worker 배포·push는 승인 후에만.
