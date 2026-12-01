-- 학생 노트 저장소. 처음 한 번: npx wrangler d1 execute college-app --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS notes (
  sub TEXT PRIMARY KEY,          -- Google 계정 번호 (이메일·이름은 저장하지 않는다)
  doc TEXT NOT NULL,             -- 학생 노트 전체 JSON (사이트의 localStorage와 같은 모양)
  rev INTEGER NOT NULL,          -- 고칠 때마다 1씩. 다른 기기에서 먼저 고쳤으면 덮어쓰지 않는다
  updated_at TEXT NOT NULL,
  day TEXT NOT NULL DEFAULT '',  -- 하루 저장 횟수 상한용
  puts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS shares (
  code TEXT NOT NULL,            -- 클래스 코드
  sub TEXT NOT NULL,             -- 학생 Google 계정 번호 (카운슬러에게는 보이지 않는다)
  snapshot TEXT NOT NULL,        -- 카운슬러 공유 사본 (지원 학교·체크리스트·에세이·AI 점수만)
  updated_at TEXT NOT NULL,
  PRIMARY KEY (code, sub)
);
CREATE INDEX IF NOT EXISTS shares_sub ON shares (sub);
CREATE TABLE IF NOT EXISTS accounts (
  sub TEXT PRIMARY KEY,          -- Google 계정 번호
  role TEXT NOT NULL,            -- 'student' 또는 'counselor'. 한 계정은 한 역할만 (서버 자료 지우기로만 풀린다)
  created_at TEXT NOT NULL
);
