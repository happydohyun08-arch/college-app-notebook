// 학생 노트 저장 (Cloudflare D1). Google 로그인한 본인 것만 읽고 쓴다.
// 표 (worker/schema.sql):
//   notes  (sub PK, doc, rev, updated_at, day, puts)   학생 노트 전체 JSON. rev = 고칠 때마다 1 오른다 (충돌 확인용)
//   shares (code, sub, snapshot, updated_at)           카운슬러에게 공유하는 사본. 동의 화면에 적은 것만 (parseSnapshot으로 다시 거른다)
// 클래스 멤버십(코드·이메일)은 예전처럼 KV(LIMITS)에 있다. 공유 사본을 쓰기 전에 멤버십을 KV에서 확인한다.
// 에세이 내용은 로그에 남기지 않는다 (wrangler.toml observability 꺼짐, 오류 응답에도 넣지 않는다).
import { parseSnapshot } from "../logic.js";

export const MAX_DOC = 1_000_000; // 글자 수. 에세이 수십 편 + AI 결과도 이 안에 든다
export const MAX_SNAPSHOT = 400_000;
export const PUTS_DAILY = 3000; // 계정당 하루 저장 횟수 상한 (사이트는 15초에 한 번 이하로 묶어 보낸다)
const MAX_CODES = 20;

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const today = () => new Date().toISOString().slice(0, 10);

/** 공유 사본을 정해진 모양으로만 받는다. 틀리거나 크면 null. */
export function cleanSnapshot(raw) {
  try {
    const text = JSON.stringify(raw);
    if (!isObj(raw) || text.length > MAX_SNAPSHOT) return null;
    return JSON.stringify(parseSnapshot(raw));
  } catch {
    return null;
  }
}

/** 이 학생이 실제로 들어간 클래스에만 사본을 쓴다. */
export async function writeShares(env, sub, codes, snapshot) {
  const snap = cleanSnapshot(snapshot);
  if (!snap) return 0;
  const now = new Date().toISOString();
  const list = [...new Set((Array.isArray(codes) ? codes : []).map(String))].slice(0, MAX_CODES);
  const ok = [];
  for (const code of list) if ((await env.LIMITS.get(`s:${sub}:${code}`)) != null) ok.push(code);
  if (!ok.length) return 0;
  await env.DB.batch(ok.map((code) =>
    env.DB.prepare("INSERT INTO shares (code, sub, snapshot, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(code, sub) DO UPDATE SET snapshot = ?3, updated_at = ?4")
      .bind(code, sub, snap, now)));
  return ok.length;
}

export const deleteShare = (env, code, sub) => env.DB.prepare("DELETE FROM shares WHERE code = ?1 AND sub = ?2").bind(code, sub).run();

/** 카운슬러가 클래스 학생들의 사본을 읽는다. subs = KV 멤버십에 있는 학생만 (나간 학생 것은 돌려주지 않는다). */
export async function readShares(env, code, subs) {
  const { results } = await env.DB.prepare("SELECT sub, snapshot, updated_at FROM shares WHERE code = ?1").bind(code).all();
  const out = new Map();
  for (const r of results ?? []) if (subs.has(r.sub)) out.set(r.sub, { snapshot: JSON.parse(r.snapshot), updatedAt: r.updated_at });
  return out;
}

// ---------- 계정 역할: 한 Google 계정은 학생이나 카운슬러 중 하나로만 ----------
export const ROLES = ["student", "counselor"];
export const accountRole = async (env, sub) =>
  (await env.DB.prepare("SELECT role FROM accounts WHERE sub = ?1").bind(sub).first())?.role ?? null;
// 역할 기록이 없는 예전 계정: 클래스를 만든 적 있으면 카운슬러, 클래스에 들어간 적 있으면 학생.
async function inferRole(env, sub) {
  if ((await env.LIMITS.list({ prefix: `o:${sub}:` })).keys.length) return "counselor";
  if ((await env.LIMITS.list({ prefix: `s:${sub}:` })).keys.length) return "student";
  return null;
}
/** 역할을 정한다. 이미 정해졌으면 그 역할을 돌려준다 (want와 달라도 바꾸지 않는다). */
export async function bindRole(env, sub, want) {
  const have = await accountRole(env, sub);
  if (have) return have;
  const role = (await inferRole(env, sub)) ?? want;
  await env.DB.prepare("INSERT INTO accounts (sub, role, created_at) VALUES (?1, ?2, ?3) ON CONFLICT(sub) DO NOTHING")
    .bind(sub, role, new Date().toISOString()).run();
  return (await accountRole(env, sub)) ?? role; // 동시에 두 기기에서 정했으면 먼저 정한 쪽
}
// 카운슬러가 서버 자료를 지우면 그 사람이 만든 클래스도 모두 지운다 (학생 멤버십·초대·공유 사본 포함).
async function deleteOwnedClasses(env, sub) {
  const kv = env.LIMITS;
  const keys = async (prefix) => (await kv.list({ prefix })).keys.map((k) => k.name);
  const codes = (await keys(`o:${sub}:`)).map((k) => k.split(":")[2]);
  for (const code of codes) {
    const dels = [`c:${code}`, `o:${sub}:${code}`];
    for (const m of await keys(`m:${code}:`)) dels.push(m, `s:${m.split(":")[2]}:${code}`);
    for (const i of await keys(`i:${code}:`)) dels.push(i, `e:${i.split(":")[2]}:${code}`);
    await Promise.all(dels.map((k) => kv.delete(k)));
    await env.DB.prepare("DELETE FROM shares WHERE code = ?1").bind(code).run();
  }
  return codes.length;
}

/** kind "data": get / put / delete / role. 돌려주는 값 = [status, body] */
export async function dataOp(body, claims, env) {
  const sub = claims.sub;
  const op = String(body.op ?? "");
  if (op === "role") {
    // 로그인 직후 사이트가 고른 역할로 부른다. 이미 다른 역할이면 conflict (사이트는 로그인을 거절한다).
    const want = String(body.want ?? "");
    if (!ROLES.includes(want)) return [400, { error: "want must be student or counselor", code: "bad_role" }];
    // 모드 전환 방식: 역할을 계정에 묶지 않는다. 예전 사이트 호환용으로 고른 역할을 그대로 돌려준다.
    return [200, { role: want, conflict: false }];
  }
  if (op === "get") {
    const row = await env.DB.prepare("SELECT doc, rev, updated_at FROM notes WHERE sub = ?1").bind(sub).first();
    return [200, row ? { doc: JSON.parse(row.doc), rev: row.rev, updatedAt: row.updated_at } : { doc: null, rev: 0, updatedAt: "" }];
  }
  if (op === "put") {
    if (!isObj(body.doc)) return [400, { error: "doc must be an object", code: "bad_doc" }];
    const doc = JSON.stringify(body.doc);
    if (doc.length > MAX_DOC) return [413, { error: "notebook too large", code: "too_large" }];
    const base = Number.isInteger(body.rev) && body.rev >= 0 ? body.rev : -1;
    if (base < 0) return [400, { error: "rev required", code: "bad_rev" }];
    const now = new Date().toISOString(), day = today();
    let changes;
    if (base === 0) {
      changes = (await env.DB.prepare("INSERT INTO notes (sub, doc, rev, updated_at, day, puts) VALUES (?1, ?2, 1, ?3, ?4, 1) ON CONFLICT(sub) DO NOTHING")
        .bind(sub, doc, now, day).run()).meta.changes;
    } else {
      changes = (await env.DB.prepare(
        "UPDATE notes SET doc = ?2, rev = rev + 1, updated_at = ?3, puts = CASE WHEN day = ?4 THEN puts + 1 ELSE 1 END, day = ?4 " +
        "WHERE sub = ?1 AND rev = ?5 AND NOT (day = ?4 AND puts >= ?6)")
        .bind(sub, doc, now, day, base, PUTS_DAILY).run()).meta.changes;
    }
    if (!changes) {
      const cur = await env.DB.prepare("SELECT rev, updated_at, day, puts FROM notes WHERE sub = ?1").bind(sub).first();
      if (cur && cur.rev === base && cur.day === day && cur.puts >= PUTS_DAILY) return [429, { error: "too many saves today", code: "too_many_saves" }];
      return [409, { error: "changed on another device", code: "conflict", rev: cur?.rev ?? 0, updatedAt: cur?.updated_at ?? "" }];
    }
    const shared = body.snapshot ? await writeShares(env, sub, body.codes, body.snapshot) : 0;
    return [200, { rev: base + 1, updatedAt: now, shared }];
  }
  if (op === "delete") {
    // 서버에 있는 이 계정의 모든 것: 노트, 공유 사본, 클래스 멤버십, 만든 클래스, 역할. 이 기기 자료는 사이트가 따로 묻는다.
    const kv = env.LIMITS;
    const owned = await deleteOwnedClasses(env, sub);
    const mine = (await kv.list({ prefix: `s:${sub}:` })).keys.map((k) => k.name.split(":")[2]);
    await Promise.all(mine.flatMap((code) => [kv.delete(`s:${sub}:${code}`), kv.delete(`m:${code}:${sub}`)]));
    await env.DB.batch([
      env.DB.prepare("DELETE FROM notes WHERE sub = ?1").bind(sub),
      env.DB.prepare("DELETE FROM shares WHERE sub = ?1").bind(sub),
      env.DB.prepare("DELETE FROM accounts WHERE sub = ?1").bind(sub),
    ]);
    return [200, { deleted: true, classes: mine.length, owned }];
  }
  return [400, { error: "unknown op" }];
}
