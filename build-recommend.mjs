// node build-recommend.mjs <IPEDS csv 폴더>: 추천 탭이 쓰는 recommend.json을 만든다.
// 필요한 IPEDS 파일 (https://nces.ed.gov/ipeds/datacenter/DataFiles.aspx 에서 zip을 받아 푼다):
//   C2024_A.csv  학위 수여 (전공별 학사 졸업생 수, AWLEVEL 5)
//   HD2024.csv   기관 정보 (LOCALE: 도시·교외·소도시·시골)
//   drvef2023.csv 등록 학생 (EFUG: 학부생 수, Fall 2023)
//   ic2023_ay.csv 학비 (CHG3AY3: 타주 학생 등록금+수수료, CHG5AY3: 기숙사·식비, 2023-24)
import fs from "node:fs";
import path from "node:path";
import { majorsOfCip, MAJOR_KEYS } from "./recommend.js";

const dir = process.argv[2];
if (!dir) throw new Error("usage: node build-recommend.mjs <ipeds csv dir>");
const find = (re) => {
  const f = fs.readdirSync(dir).find((n) => re.test(n));
  if (!f) throw new Error(`missing ${re} in ${dir}`);
  return path.join(dir, f);
};
// 따옴표 안의 쉼표만 조심하면 되는 IPEDS CSV
function* rows(file) {
  const lines = fs.readFileSync(file, "utf8").replace(/^﻿/, "").split(/\r?\n/);
  const split = (l) => { const out = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out; };
  const head = split(lines[0]).map((h) => h.trim().toUpperCase());
  for (const l of lines.slice(1)) if (l.trim()) { const v = split(l); yield Object.fromEntries(head.map((h, i) => [h, v[i]])); }
}
const num = (v) => (v == null || v === "" || !/^-?\d+(\.\d+)?$/.test(v.trim()) || Number(v) < 0 ? null : Number(v));

const schools = JSON.parse(fs.readFileSync(new URL("./schools.json", import.meta.url), "utf8"));
const ids = new Set(schools.map((s) => s.id));
const out = Object.fromEntries([...ids].map((id) => [id, { m: {}, b: 0 }]));

// 전공: 첫째·둘째 전공 모두 센다 (MAJORNUM 1, 2). 총계 줄(CIPCODE 99)은 뺀다.
for (const r of rows(find(/^c2024_a\.csv$/i))) {
  if (r.AWLEVEL !== "5" || !ids.has(r.UNITID) || r.CIPCODE.startsWith("99")) continue;
  const n = num(r.CTOTALT) ?? 0;
  if (!n) continue;
  const o = out[r.UNITID];
  if (r.MAJORNUM === "1") o.b += n;
  for (const k of majorsOfCip(r.CIPCODE)) o.m[k] = (o.m[k] ?? 0) + n;
}
const SET = { 1: "city", 2: "suburb", 3: "town", 4: "rural" };
for (const r of rows(find(/^hd2024\.csv$/i))) if (ids.has(r.UNITID)) { const s = SET[String(r.LOCALE ?? "")[0]]; if (s) out[r.UNITID].set = s; }
for (const r of rows(find(/^drvef2023\.csv$/i))) if (ids.has(r.UNITID) && num(r.EFUG) != null) out[r.UNITID].ug = num(r.EFUG);
for (const r of rows(find(/^ic2023_ay\.csv$/i))) {
  if (!ids.has(r.UNITID)) continue;
  if (num(r.CHG3AY3)) out[r.UNITID].tf = num(r.CHG3AY3);
  if (num(r.CHG5AY3)) out[r.UNITID].rb = num(r.CHG5AY3);
}
for (const o of Object.values(out)) if (!o.b) { delete o.b; if (!Object.keys(o.m).length) delete o.m; }

const meta = {
  built: new Date().toISOString().slice(0, 10),
  majors: MAJOR_KEYS,
  sources: {
    m: "IPEDS Completions 2023-24 (C2024_A), bachelor's degrees (AWLEVEL 5), first and second majors, by CIP code",
    b: "IPEDS Completions 2023-24 (C2024_A), all bachelor's degrees, first majors",
    set: "IPEDS Institutional Characteristics 2024 (HD2024) LOCALE",
    ug: "IPEDS Fall Enrollment 2023 derived (DRVEF2023) EFUG",
    tf: "IPEDS Institutional Characteristics 2023-24 (IC2023_AY) CHG3AY3, out-of-state tuition and fees",
    rb: "IPEDS Institutional Characteristics 2023-24 (IC2023_AY) CHG5AY3, on-campus room and board",
  },
  url: "https://nces.ed.gov/ipeds/datacenter/DataFiles.aspx",
};
fs.writeFileSync(new URL("./recommend.json", import.meta.url), JSON.stringify({ meta, s: out }));
const vals = Object.values(out);
console.log(JSON.stringify({ schools: vals.length, with_majors: vals.filter((o) => o.m).length, with_size: vals.filter((o) => o.ug != null).length, with_setting: vals.filter((o) => o.set).length, with_cost: vals.filter((o) => o.tf && o.rb).length }));
