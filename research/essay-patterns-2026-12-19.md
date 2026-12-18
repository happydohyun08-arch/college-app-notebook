# 에세이 패턴 학습 2026-12-19

확인일: 2026-12-19 (KST). 원문 복사 없이 구조·패턴과 20단어 미만 인용만 남김.

## 읽은 자료
| # | 출처 | 날짜 | 핵심 |
|---|---|---|---|
| 1 | Notre Dame — Write Your Best Essay Part 2 (Zach Klonsinski) https://admissions.nd.edu/visit-engage/stories-news/how-to-write-a-great-essay-tips-from-a-notre-dame-admissions-counselor-part-2/ | 2020-07-29 | "revealing themselves through their topic, not in writing about their topic". 신념 에세이는 신념 내용보다 도전받을 여지에 열려 있는지가 위험 요소. 과교정하면 글이 다 비슷해짐. 피드백 독자 고르는 기준 3가지 |
| 2 | USC — How to Write a Compelling College Essay (Natasha Hunter) https://www.admissionblog.usc.edu/p/how-to-write-a-compelling-college | 2025-07-02 | "Don't write about what you think we want to read." 평범한 소재 가능, 배경보다 why, 이야기 1–2개로 좁히기, 남이 뽑은 요점이 내 의도와 맞는지 확인 |
| 3 | USC — Why U.S. Universities Ask for So Many Essays (Tyler Swartout, 국제 사정관) https://www.admissionblog.usc.edu/p/why-us-universities-ask-for-so-many | 2025-10-17 | 국제학생은 나라마다 시험 체계가 달라 에세이가 그 공백을 메움. "You don't need a dramatic life story." 큰 단어·막연한 아이디어 금지 |
| 4 | Georgia Tech — I've heard that one before (Rick Clark) https://sites.gatech.edu/admission-blog/2016/10/19/college-admission-essays-ive-heard-that-one-before/ | 2016-10-19 (오래된 개인 관점 글) | "there is no completely unique topic". 흔한 주제 목록(스포츠 비유·선교 여행·멘토·할머니)보다 첫 1–2문장의 목소리가 중요. 활동 목록은 중요한 것부터 |
| 5 | Vanderbilt — Expert Advice https://admissions.vanderbilt.edu/apply/expert-advice/ | 날짜 없음(© 2026) | "Tell us something we don't already know." 가족 이야기는 그 사람의 영향에 초점, 원서 반복 금지, AI가 사고를 대신하면 안 됨 |
| 6 | Rice — Tips for Applying to Rice https://admission.rice.edu/blog/in-the-know/applying-to-rice-tips | 2023-08-09 | Supplement는 복붙 금지, 학과·위치·학생 문화 중 끌리는 점을 구체적으로. 일·가족 돌봄도 중요한 맥락 |
| 참고 | Colorado College App Advice 9 https://www.coloradocollege.edu/admission/apply/app-advice-9.html | 2026-08-03 | 영상 위주라 본문 정보 적음(보조) |
| 실패 | U-Michigan 블로그 | — | 403으로 못 읽음 |

## 발견한 패턴
1. **소재 독창성보다 소재를 통해 드러나는 학생** — ND·GT·USC가 모두 "흔한 소재도 된다, 대신 그 소재로 학생이 보여야 한다"는 입장. 기존 rubric은 '무거운 소재 가점 금지'만 있고 '흔한 소재 감점 금지'는 없었음 → v8.4에 추가.
2. **신념·가치관 에세이의 판정 축은 '열린 태도'** — ND: 학교와 신념이 달라도 불이익은 드묾, 위험은 도전받기를 거부하는 모습. 기존 community의 '차이를 넘는 대화'와 겹치지 않는 personal 쪽 공백 → '닫힌 확신' 약점 패턴 추가.
3. **첨삭 과정 코칭**(rubric이 아니라 개인 첨삭용) — 피드백 독자는 ① 이름 없이도 내 글인지 알아볼 사람 ② 비판을 편하게 받을 수 있는 사람 ③ 좋은 편집자. 독자가 뽑은 요점과 내 의도를 대조(USC). 과교정 경계(ND, 기존 12-15 기준과 일치).

## rubric.md 반영 (v8.3 → v8.4, 로컬만)
- 채점 절차 5번: 흔한 소재 감점 금지 + 첫 문단 안의 구별되는 디테일·목소리로 판정.
- 흔한 약점 패턴: '닫힌 확신' 추가 → 자기 성찰.
- `node check.mjs` 통과. Worker 배포·push는 하지 않음(승인 필요).
