// kind "admin": 운영자용 통계 (열람 전용). 개인별 자료(노트·에세이·이메일·계정 번호)는 내보내지 않는다.
// - 관리자: env.ADMIN_EMAILS (쉼표 구분, `npx wrangler secret put ADMIN_EMAILS`로 넣는다. 저장소에 적지 않는다)
//   Google이 확인한 이메일(email_verified)이 목록에 있어야 한다. 목록이 비어 있으면 아무도 못 본다.
// - 숫자는 D1·KV에서 모두 집계(COUNT·SUM)로만 읽는다. 학생 글은 서버 밖으로 나가지 않는다.
// - 일부러 쓰기 동작이 없다 (지우기·고치기 없음).

/** 관리자인지. claims = 확인된 Google 토큰 내용 */
export function isAdmin(claims, env) {
  const email = claims?.email_verified === true ? String(claims.email ?? "").trim().toLowerCase() : "";
  if (!email) return false;
  const list = String(env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(email);
}

const DAY = 86_400_000;
const isoDay = (t) => new Date(t).toISOString().slice(0, 10);

// KV 키 개수 (1,000개씩 넘겨 가며). 값은 읽지 않는다.
async function countKeys(kv, prefix, cap = 50_000) {
  let n = 0, cursor;
  do {
    const page = await kv.list({ prefix, cursor });
    n += page.keys.length;
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor && n < cap);
  return n;
}

/** 통계 묶음. 돌려주는 값 = [status, body] */
export async function adminOp(body, claims, env, { now = Date.now(), cap = null } = {}) {
  if (!isAdmin(claims, env)) return [403, { error: "admin only", code: "not_admin" }];
  if (String(body.op ?? "stats") !== "stats") return [400, { error: "unknown op" }];
  const since = (days) => new Date(now - days * DAY).toISOString();
  const db = env.DB;

  const [users, byDay, modes, legacyRoles, shares] = await Promise.all([
    // 서버에 노트를 저장한 계정 = Google로 로그인해 쓴 사람
    db.prepare(`SELECT COUNT(*) AS total,
        SUM(updated_at >= ?1) AS d1, SUM(updated_at >= ?2) AS d7, SUM(updated_at >= ?3) AS d30,
        SUM(json_array_length(doc, '$.essays')) AS essays,
        SUM(json_array_length(doc, '$.apps')) AS apps,
        SUM(json_array_length(doc, '$.activities')) AS activities
      FROM notes WHERE json_valid(doc)`).bind(since(1), since(7), since(30)).first(),
    // 날짜별: 그날이 마지막 저장일인 계정 수 (최근 30일)
    // 별칭을 day로 하면 notes.day 열(하루 저장 횟수용)로 묶여 버린다 → d
    db.prepare("SELECT substr(updated_at, 1, 10) AS d, COUNT(*) AS n FROM notes WHERE updated_at >= ?1 GROUP BY d ORDER BY d")
      .bind(since(30)).all(),
    // 학생/카운슬러 모드 (노트에 저장된 설정값)
    db.prepare("SELECT COALESCE(json_extract(doc, '$.role'), 'unset') AS role, COUNT(*) AS n FROM notes WHERE json_valid(doc) GROUP BY role").all(),
    // 예전 역할 기록 (지금은 새로 쓰지 않는다)
    db.prepare("SELECT role, COUNT(*) AS n FROM accounts GROUP BY role").all(),
    db.prepare("SELECT COUNT(DISTINCT code) AS classes, COUNT(*) AS n FROM shares").first(),
  ]);

  const kv = env.LIMITS;
  const today = isoDay(now), yesterday = isoDay(now - DAY);
  const [classes, members, invites, aiToday, aiYesterday] = await Promise.all([
    countKeys(kv, "c:"), countKeys(kv, "m:"), countKeys(kv, "i:"),
    kv.get(`all:${today}`), kv.get(`all:${yesterday}`), // 48시간 뒤 자동 삭제되는 전체 횟수
  ]);

  const rows = (r) => r?.results ?? [];
  return [200, {
    generatedAt: new Date(now).toISOString(),
    users: {
      total: users?.total ?? 0,
      active1d: users?.d1 ?? 0, active7d: users?.d7 ?? 0, active30d: users?.d30 ?? 0,
      modes: Object.fromEntries(rows(modes).map((x) => [x.role, x.n])),
      legacyRoles: Object.fromEntries(rows(legacyRoles).map((x) => [x.role, x.n])),
    },
    lastActiveByDay: rows(byDay).map((x) => ({ day: x.d, n: x.n })),
    content: { essays: users?.essays ?? 0, apps: users?.apps ?? 0, activities: users?.activities ?? 0 },
    classes: { classes, members, pendingInvites: invites, sharedCopies: shares?.n ?? 0 },
    ai: { today: Number(aiToday ?? 0), yesterday: Number(aiYesterday ?? 0), dailyCap: cap },
  }];
}
