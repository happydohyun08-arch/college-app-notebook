import { buildSnapshot, parseSnapshot, localizeEval, localizeOrder, SCHOOL_FIELDS, matchesSchoolField, classify, addEstimates, daysUntil, dday, loadData, signedUp, syncPlan, TERMS_VERSION, roleOf, outSaveState, signinSteps, roleAfterSignin, tabVisible, homeTab, setupProgress, wordCheck, essayKind, ESSAY_KINDS, newApp, addAppOnce, STATUSES, CHECK_ITEMS, CHECK_STATES, appProgress, readyCount, findSchool, itemGroups, studentSummary, totalHours, MAX_ACTIVITIES, MAX_HONORS, buildHighlights, highlightTone } from "./logic.js?v=notebook-20261214d";
import { STR, ACTIVITY_TYPES, GRADES, RECOGNITION } from "./i18n.js?v=notebook-20261214d";

// Worker 주소. 바꾸면 worker/wrangler.toml의 ALLOWED_ORIGIN도 사이트 주소와 맞아야 한다.
const WORKER_URL = "https://college-essay-eval.personalcollegemanager.workers.dev";
const KEY = "college-app.v1";
const ROUNDS = ["ED", "ED2", "EA", "REA", "RD", "UC", "other"];
const CRIT_KEY = { "질문 적합성": "c_fit", 구체성: "c_specific", "자기 성찰": "c_reflect", 구성: "c_structure", "문장·목소리": "c_voice" };

const $ = (s) => document.querySelector(s);
// 학생이 쓴 글은 모두 textContent/value로만 넣는다 (innerHTML 금지: 가져온 파일의 스크립트 실행 방지).
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.startsWith("on") ? e.addEventListener(k.slice(2), v) : (e[k] = v);
  e.append(...kids.filter((k) => k != null && k !== false));
  return e;
}

let data;
try {
  data = loadData(localStorage.getItem(KEY));
} catch {
  data = loadData(null);
}
let lang = window.displayPreferences.lang;
const t = (k) => STR[lang][k] ?? k;

// stamp=false: 서버에서 받은 자료를 그대로 적을 때 (저장 시각을 바꾸지 않고 다시 올리지 않는다)
function save(stamp = true) {
  try {
    if (stamp) data.savedAt = new Date().toISOString();
    localStorage.setItem(KEY, JSON.stringify(data));
    $("#storeWarn").hidden = true;
    renderSidebarMeta();
    if (tab === "home") renderHome();
    if (stamp) cloudQueue();
  } catch {
    $("#storeWarn").hidden = false;
  }
}

// ---------- 언어 ----------
function applyLang() {
  document.documentElement.lang = lang;
  document.title = t("title");
  for (const n of document.querySelectorAll("[data-t]")) {
    const k = n.dataset.t;
    k.endsWith("_html") ? (n.innerHTML = t(k)) : (n.textContent = t(k)); // _html은 운영자가 쓴 i18n.js 글뿐이다
  }
  paintSignup();
  paintThemeBtn();
  renderAll();
  if (!document.body.classList.contains("out")) headLogin(); // 버튼 언어도 바꾼다
}
function toggleLang() {
  lang = lang === "ko" ? "en" : "ko";
  data.lang = lang;
  window.displayPreferences.setLang(lang);
  if (data.ageOk) save(); // 노트 자료는 나이 확인 뒤에만 저장한다
  applyLang();
}
$("#langBtn").addEventListener("click", toggleLang);

// ---------- 화면 모드 (밝게/어둡게) ----------
// 화면 설정은 가입 여부와 무관하게 두 페이지에서 공유한다.
const THEME_KEY = "college-app.theme";
try { const th = localStorage.getItem(THEME_KEY); if (th === "dark" || th === "light") document.documentElement.dataset.theme = th; } catch {}
const isDark = () => (document.documentElement.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
function paintThemeBtn() {
  $("#themeBtn").textContent = isDark() ? "☀" : "☾";
  $("#themeBtn").ariaLabel = $("#themeBtn").title = t(isDark() ? "theme_light" : "theme_dark");
}
$("#themeBtn").addEventListener("click", () => {
  const next = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  window.displayPreferences.setTheme(next);
  paintThemeBtn();
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paintThemeBtn);

// ---------- 탭 ----------
let tab = homeTab(roleOf(data)); // 학생은 홈, 카운슬러는 카운슬러 탭으로
function renderSidebarMeta() {
  const actN = data.activities.length + data.honors.length;
  const navAct = $("#navActN");
  navAct.hidden = actN === 0;
  navAct.textContent = String(actN);
  const urgentN = data.apps.filter((a) => {
    if (a.status !== "prep") return false;
    const d = daysUntil(a.deadline);
    return d != null && d <= 7;
  }).length;
  const navApps = $("#navAppsN");
  navApps.hidden = data.apps.length === 0;
  navApps.classList.toggle("hot", urgentN > 0);
  navApps.textContent = String(urgentN > 0 ? urgentN : data.apps.length);
  const navEssays = $("#navEssaysN");
  navEssays.hidden = data.essays.length === 0;
  navEssays.textContent = String(data.essays.length);
  const sp = setupProgress(data);
  $("#setupTxt").textContent = sp.done === sp.total ? t("setup_done") : t("setup_prog").replace("{n}", sp.done);
  $("#setupBar").style.width = `${Math.round((sp.done / sp.total) * 100)}%`;
}
function renderHome() {
  if (!schools && data.apps.length) loadSchools().then(() => tab === "home" && renderHome(), () => {});
  const byDl = [...data.apps].filter((a) => a.status === "prep" && daysUntil(a.deadline) != null && daysUntil(a.deadline) >= 0)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const nxt = byDl[0];
  $("#homeNextDl").textContent = nxt ? dday(nxt.deadline) : "–";
  $("#homeNextSchool").textContent = nxt ? (nxt.school || t("school_ph")) : "";
  const { ready, total } = readyCount(data.apps, data.essays, schools);
  $("#homeReadyN").textContent = total ? `${ready} / ${total}` : "–";
  $("#homeEssayN").textContent = String(data.essays.length);
  const sp = setupProgress(data);
  $("#homeStepTxt").textContent = `${sp.done} / ${sp.total}`;
  sp.steps.forEach((done, i) => $(`#stepRow${i}`).classList.toggle("done", done));
}
$("#stepGo0").addEventListener("click", () => showTab("profile"));
$("#stepGo1").addEventListener("click", () => showTab("schools"));
$("#stepGo2").addEventListener("click", () => showTab("essays"));

function showTab(id) {
  const role = roleOf(data);
  if (!tabVisible(role, id)) id = homeTab(role); // 카운슬러는 학생용 탭을 열 수 없다
  tab = id;
  for (const b of document.querySelectorAll("#tabs button")) b.toggleAttribute("data-role-off", !tabVisible(role, b.dataset.tab));
  for (const g of document.querySelectorAll('#tabs [data-grp="student"]')) g.toggleAttribute("data-role-off", role === "counselor");
  $("#clStudent").toggleAttribute("data-role-off", role === "counselor"); // 클래스 참여는 학생만
  $("#roleNow").textContent = t(`role_now_${role}`);
  $("#roleSwitch").textContent = t(role === "counselor" ? "role_to_student" : "role_to_counselor");
  $("#modeBtn").textContent = t(role === "counselor" ? "mode_student" : "mode_counselor");
  $("#modeBtn").title = t(role === "counselor" ? "role_to_student" : "role_to_counselor");
  for (const b of document.querySelectorAll("#tabs button")) b.setAttribute("aria-current", String(b.dataset.tab === id));
  for (const s of document.querySelectorAll("main > section")) s.hidden = s.id !== id;
  renderSidebarMeta();
  if (id === "home") renderHome();
  if (id === "schools") renderSchools();
  if (id === "apps") renderApps();
  if (id === "class") { gdScript(); renderClass(); }
  if (id === "backup") gdScript(); // 드라이브 가져오기 버튼을 누를 때 팝업이 막히지 않도록 미리 불러 둔다
}
$("#tabs").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-tab]");
  if (btn) showTab(btn.dataset.tab);
});

// ---------- 시작 페이지와 가입 (약관 동의) ----------
// 가입 = 서버 계정이 아니라 이 브라우저에 내 노트를 만드는 것. 동의 전에는 아무것도 저장하지 않는다.
const gate = $("#gate");
// 시작 페이지를 보여 준다. 가입한 사람에게는 시작 버튼이 '내 노트로 가기'가 된다.
function setView(landing = !signedUp(data)) {
  document.body.classList.toggle("out", landing);
  if (!landing) headLogin(); // 첫 화면(가입 전)에서는 Google 스크립트를 불러오지 않는다
  paintSignup();
}
// 로그인 전: 'Google로 학생/카운슬러 로그인' 두 개. 비로그인으로 이미 노트가 있으면 '내 노트 열기'. 로그인 뒤: '내 노트 열기' 하나만.
function paintSignup() {
  const hasNote = signedUp(data);
  for (const b of document.querySelectorAll("[data-signup]")) {
    b.textContent = t(signedIn() && b.dataset.role === "student" ? "land_back" : b.dataset.t);
    b.toggleAttribute("data-role-off", signedIn() && b.dataset.role === "counselor");
  }
  for (const b of document.querySelectorAll("[data-try]")) {
    b.textContent = t(hasNote ? "land_back" : b.dataset.t);
    b.toggleAttribute("data-role-off", signedIn());
  }
}
const goHome = () => { setView(true); scrollTo(0, 0); };
$("#brand").addEventListener("click", goHome);
$("#brand").addEventListener("keydown", (e) => e.key === "Enter" && goHome());
const gc = [...document.querySelectorAll("#gate .gc")];
const gateCheck = () => {
  $("#gateAll").checked = gc.every((c) => c.checked);
  $("#gateOk").disabled = !gc.every((c) => c.checked);
};
for (const c of gc) c.addEventListener("change", gateCheck);
$("#gateAll").addEventListener("change", (e) => { for (const c of gc) c.checked = e.target.checked; $("#gateMsg").textContent = ""; gateCheck(); });
// 역할 고르기 = Google 로그인의 첫 단계: (동의) → Google 로그인 → 드라이브 맞추기 → 그 역할로 연다.
let pickedRole = null;
function pickRole(role) {
  pickedRole = role;
  const [step] = signinSteps({ signedUp: signedUp(data), signedIn: signedIn() });
  if (step === "consent") { $("#gateMsg").textContent = ""; return gate.showModal(); }
  askGoogle();
}
for (const b of document.querySelectorAll("[data-signup]")) b.addEventListener("click", () => {
  if (signedIn()) return setView(false), showTab(tab), scrollTo(0, 0); // '내 노트 열기'
  pickRole(b.dataset.role);
});
// GSI는 자기 버튼(또는 One Tap)으로만 로그인 창을 연다: 역할을 고르면 작은 창에 Google 버튼을 그린다.
function askGoogle() {
  if (signedIn()) return finishSignin(jwt(idToken).sub);
  $("#signAsH").textContent = t(`signas_${pickedRole}`);
  renderLogin($("#signAsBtn"));
  $("#signAs").showModal();
}
async function finishSignin(sub) {
  const want = roleAfterSignin(pickedRole, data);
  pickedRole = null;
  $("#signAs").close();
  const role = sub ? await bindAccount(want) : want; // 한 계정은 한 역할만. 다른 역할 계정이면 여기서 멈춘다
  if (!role) return;
  if (sub && sub !== cloudSub) await cloudConnect(sub); // 서버 자료를 먼저 불러온 뒤에
  else cloudQueue(true); // 같은 계정으로 다시 로그인: 멈춰 있던 저장을 보낸다
  if (role === "student") loadMine();
  openAs(role); // 계정의 역할로 연다 (다른 역할 화면은 숨기기만, 지우지 않는다)
}
// 페이지를 열 때의 자동 로그인: 저장된 역할로 계정을 확인하고, 맞으면 서버와 맞춘다. 화면은 바꾸지 않는다.
async function autoSignin(sub) {
  const role = await bindAccount(roleOf(data));
  if (!role) return;
  if (roleOf(data) !== role) { data.role = role; save(); }
  await cloudConnect(sub);
  if (role === "student") loadMine();
}
// 학생·카운슬러는 모드라서 계정에 묶지 않는다. 고른 모드로 그대로 연다.
async function bindAccount(want) { return want; }
// 학생 모드 ↔ 카운슬러 모드. 같은 계정, 자료는 지우지 않고 화면만 바꾼다.
function switchMode() {
  data.role = roleOf(data) === "counselor" ? "student" : "counselor";
  save();
  if (data.role === "student" && signedIn()) loadMine();
  showTab(homeTab(data.role));
}
$("#roleSwitch").addEventListener("click", switchMode);
$("#modeBtn").addEventListener("click", switchMode);
// 카운슬러 전용 주소: ?mode=counselor (counselor.html이 여기로 보낸다)
if (new URLSearchParams(location.search).get("mode") === "counselor" && roleOf(data) !== "counselor") { data.role = "counselor"; if (data.ageOk) save(); }
// 로그인만 되돌린다 (이 기기 자료는 그대로). 자동 로그인도 끈다.
function dropSignin() {
  idToken = null;
  aiLeft = null;
  cloudSub = "";
  myClasses = [];
  try { localStorage.removeItem(GSI_KEY); } catch {}
  try { google.accounts.id.disableAutoSelect(); } catch {}
  renderClass();
  headLogin();
  sendState();
}
function openAs(role) {
  if (roleOf(data) !== role) { data.role = role; save(); }
  setView(false);
  showTab(homeTab(role));
  scrollTo(0, 0);
}
$("#signAsLater").addEventListener("click", () => { const r = pickedRole; pickedRole = null; $("#signAs").close(); openAs(roleAfterSignin(r, data)); });
$("#signAsCancel").addEventListener("click", () => $("#signAs").close());
$("#signAs").addEventListener("close", () => { if (!signedIn()) pickedRole = null; });
// '로그인 없이 써 보기': 동의만 받고 Google 로그인 없이 이 브라우저 노트로 연다 (서버에 저장하지 않는다).
let tryOnly = false;
for (const b of document.querySelectorAll("[data-try]")) b.addEventListener("click", () => {
  if (signedUp(data)) return openAs(roleOf(data));
  tryOnly = true;
  pickedRole = "student";
  $("#gateMsg").textContent = "";
  gate.showModal();
});
$("#gateCancel").addEventListener("click", () => { pickedRole = null; tryOnly = false; gate.close(); });
$("#gateOk").addEventListener("click", () => {
  data.ageOk = true;
  data.consent = { version: TERMS_VERSION, at: new Date().toISOString() };
  data.lang = lang;
  save();
  gate.close();
  if (tryOnly) { tryOnly = false; const r = pickedRole; pickedRole = null; return openAs(roleAfterSignin(r, data)); }
  askGoogle(); // 역할은 서버 자료를 불러온 뒤에 적용한다
});
$("#gateNo").addEventListener("click", () => {
  $("#gateMsg").textContent = t("gate_under");
  for (const c of [...gc, $("#gateAll")]) c.checked = false;
  gateCheck();
});

// ---------- 내 정보 ----------
const profileForm = $("#profileForm");
function fillProfile() {
  for (const f of profileForm.querySelectorAll("[name]")) f.value = data.profile[f.name] ?? "";
  $("#legacy").hidden = !data.profile.legacy;
}
profileForm.addEventListener("input", (e) => {
  if (!e.target.name) return;
  data.profile[e.target.name] = e.target.value;
  save();
});

// ---------- 공통 입력 부품 ----------
function select(options, value, onchange, label = (o) => o) {
  const s = el("select", { onchange }, ...options.map((o) => el("option", { value: o, textContent: label(o) })));
  s.value = value;
  return s;
}
function textField(obj, k, max, labelKey, onchange) {
  const counter = el("span", { className: "counter muted", textContent: `${obj[k].length}/${max}` });
  const input = el("input", {
    value: obj[k], maxLength: max,
    oninput: (e) => { obj[k] = e.target.value; counter.textContent = `${obj[k].length}/${max}`; save(); onchange?.(); },
  });
  return el("div", {}, el("label", {}, t(labelKey), counter), input);
}
function chips(obj, k, options) {
  return el("div", { className: "chips" }, ...options.map((o) =>
    el("label", {}, el("input", { type: "checkbox", checked: obj[k].includes(o), onchange: (e) => {
      obj[k] = e.target.checked ? [...obj[k], o].filter((x, i, a) => a.indexOf(x) === i) : obj[k].filter((x) => x !== o);
      obj[k].sort((a, b) => options.indexOf(a) - options.indexOf(b));
      save();
    } }), o)));
}
function move(list, i, d, rerender) {
  const j = i + d;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  save();
  rerender();
}
function itemHead(i, title, list, rerender) {
  return el("div", { className: "item-head" },
    el("span", { className: "num-badge", textContent: String(i + 1) }),
    el("b", { textContent: title || t("empty") }),
    el("button", { className: "btn ghost mini", textContent: "↑", title: t("up"), disabled: i === 0, onclick: () => move(list, i, -1, rerender) }),
    el("button", { className: "btn ghost mini", textContent: "↓", title: t("down"), disabled: i === list.length - 1, onclick: () => move(list, i, 1, rerender) }),
    el("button", { className: "btn ghost mini", textContent: t("del"), onclick: () => { list.splice(i, 1); save(); rerender(); } }));
}

// ---------- 활동 (Common App 10개) ----------
function renderActivities() {
  $("#actList").replaceChildren(...(data.activities.length ? data.activities.map((a, i) => {
    const head = itemHead(i, [a.position, a.org].filter(Boolean).join(" · "), data.activities, renderActivities);
    const retitle = () => (head.querySelector("b").textContent = [a.position, a.org].filter(Boolean).join(" · ") || t("empty"));
    const num = (k, max) => el("input", { type: "number", min: 0, max, value: a[k], oninput: (e) => { a[k] = e.target.value; save(); } });
    return el("div", { className: "card item" }, head,
      el("div", { className: "grid" },
        el("div", {}, el("label", { textContent: t("a_type") }), select(["", ...ACTIVITY_TYPES], a.type, (e) => { a.type = e.target.value; save(); })),
        textField(a, "position", 50, "a_position", retitle),
        textField(a, "org", 100, "a_org", retitle)),
      textField(a, "desc", 150, "a_desc"),
      el("label", { textContent: t("a_grades") }), chips(a, "grades", GRADES),
      el("div", { className: "grid" },
        el("div", {}, el("label", { textContent: t("a_timing") }),
          select(["", "school", "break", "all"], a.timing, (e) => { a.timing = e.target.value; save(); }, (o) => (o ? t(`timing_${o}`) : "–"))),
        el("div", {}, el("label", { textContent: t("a_hours") }), num("hours", 168)),
        el("div", {}, el("label", { textContent: t("a_weeks") }), num("weeks", 52))),
      el("label", { className: "check" }, el("input", { type: "checkbox", checked: a.college, onchange: (e) => { a.college = e.target.checked; save(); } }), t("a_college")));
  }) : [el("p", { className: "muted", textContent: t("act_empty") })]));
  $("#actCount").textContent = `${data.activities.length} / ${MAX_ACTIVITIES}`;
  $("#addAct").disabled = data.activities.length >= MAX_ACTIVITIES;
}
$("#addAct").addEventListener("click", () => {
  if (data.activities.length >= MAX_ACTIVITIES) return;
  data.activities.push({ id: crypto.randomUUID(), type: "", position: "", org: "", desc: "", grades: [], timing: "", hours: "", weeks: "", college: false });
  save();
  renderActivities();
});

// ---------- 수상 (Common App 5개) ----------
function renderHonors() {
  $("#honList").replaceChildren(...(data.honors.length ? data.honors.map((h, i) => {
    const head = itemHead(i, h.title, data.honors, renderHonors);
    return el("div", { className: "card item" }, head,
      textField(h, "title", 100, "h_title", () => (head.querySelector("b").textContent = h.title || t("empty"))),
      el("label", { textContent: t("h_grades") }), chips(h, "grades", GRADES),
      el("label", { textContent: t("h_level") }), chips(h, "levels", RECOGNITION));
  }) : [el("p", { className: "muted", textContent: t("hon_empty") })]));
  $("#honCount").textContent = `${data.honors.length} / ${MAX_HONORS}`;
  $("#addHon").disabled = data.honors.length >= MAX_HONORS;
}
$("#addHon").addEventListener("click", () => {
  if (data.honors.length >= MAX_HONORS) return;
  data.honors.push({ id: crypto.randomUUID(), title: "", grades: [], levels: [] });
  save();
  renderHonors();
});

// ---------- AI로 보내기 (동의 창 공용) ----------
let pending = null;
function askConsent(lines, go) {
  $("#sendWhat").replaceChildren(...lines.map((l) => el("li", { textContent: l })));
  $("#sendOk").checked = false;
  $("#sendGo").disabled = true;
  pending = go;
  showLogin();
  $("#send").showModal();
}
// 보내기는 동의 체크 + Google 로그인 둘 다 있어야 켜진다.
const sendState = () => ($("#sendGo").disabled = !($("#sendOk").checked && signedIn()));
$("#sendOk").addEventListener("change", sendState);
$("#sendCancel").addEventListener("click", () => { pending = null; $("#send").close(); });
$("#sendGo").addEventListener("click", () => {
  const go = pending;
  pending = null;
  $("#send").close();
  go?.();
});
// ---------- AI용 Google 로그인 ----------
// Drive 백업용 access token과 별개로 'Sign in with Google' ID 토큰을 받아 Worker에 보낸다. 메모리에만 둔다.
// Worker는 서명을 확인하고 계정 번호(sub)의 해시로만 하루 횟수를 센다.
let idToken = null, aiLeft = null, gsiInit = false;
const tokenExp = (tok) => (jwt(tok).exp ?? 0) * 1000;
const signedIn = () => !!idToken && tokenExp(idToken) > Date.now() + 60000;
// 같은 로그인을 동의 창(#sendLogin)과 상단 바(#headLogin, compact) 두 곳에 그린다.
const showLogin = () => renderLogin($("#sendLogin"), false, t("ai_login"));
const headLogin = () => (paintSignup(), ($("#outBtn").hidden = !signedIn()), renderLogin($("#headLogin"), true));
// 새로고침해도 로그인 상태를 잇기 위해 '로그인했었다' 표시만 저장한다 (토큰은 저장하지 않는다).
const GSI_KEY = "college-app.gsi";
const wasIn = () => { try { return localStorage.getItem(GSI_KEY) === "1"; } catch { return false; } };
const jwt = (tok) => { try { return JSON.parse(atob(tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch { return {}; } };
function onCredential(r) {
  idToken = r.credential;
  aiLeft = null;
  try { localStorage.setItem(GSI_KEY, "1"); } catch {}
  const { sub, email } = jwt(idToken);
  gdHint = email;
  if (pickedRole) finishSignin(sub); // 역할을 고르고 로그인했다
  else if (signedUp(data) && sub && sub !== cloudSub) autoSignin(sub); // 자동 로그인: 계정 역할 확인 → 서버 연결
  else if (sub === cloudSub) { if (roleOf(data) === "student") loadMine(); cloudQueue(true); }
  headLogin();
  if ($("#send").open) showLogin();
  sendState();
}
async function gsiReady() {
  await gdScript();
  if (gsiInit) return;
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onCredential, auto_select: true });
  gsiInit = true;
  // ponytail: 페이지를 열 때 한 번만 조용히 다시 로그인한다. 1시간 뒤 토큰이 끝나면 버튼을 한 번 누른다.
  if (wasIn() && signedUp(data)) google.accounts.id.prompt();
}
// 상단 바의 작은 계정 버튼: 사진(있으면) + '계정'. 누르면 로그아웃 창을 연다.
function acctBtn() {
  const { email, picture } = jwt(idToken);
  return el("button", { className: "btn ghost acct", title: email || "", onclick: askSignOut },
    picture && el("img", { src: picture, alt: "", referrerPolicy: "no-referrer" }), t("acct"));
}
async function renderLogin(box, compact = false, note = "") {
  if (signedIn()) {
    const status = el(compact ? "span" : "p", { className: "muted", textContent: (aiLeft == null ? t("ai_daily") : t("ai_left").replace("{n}", aiLeft)) + (compact && cloudSub ? ` · ${t(data.savedAt === sync.savedAt ? "cloud_on" : "cloud_pending")}` : "") });
    if (!compact) return void box.replaceChildren(status);
    return void box.replaceChildren(...[status,
      needClick && el("button", { className: "btn ghost", textContent: t("cloud_connect"), onclick: () => cloudConnect(jwt(idToken).sub) }),
      acctBtn()].filter(Boolean));
  }
  if (compact) { // 상단 바: 로그인 전에는 역할 두 개 중 하나를 고르면 Google 로그인으로 간다
    box.replaceChildren(...["student", "counselor"].map((r) => el("button", { className: "btn ghost", textContent: t(`head_${r}`), onclick: () => pickRole(r) })));
    return void gsiReady().catch(() => {});
  }
  const btn = el("div");
  box.replaceChildren(...(note ? [el("p", { textContent: note })] : []), btn);
  try {
    await gsiReady();
    google.accounts.id.renderButton(btn, { theme: "outline", text: "signin_with", locale: lang });
  } catch (e) {
    box.append(el("p", { className: "muted", textContent: e.message }));
  }
}
async function callWorker(body) {
  const res = await fetch(WORKER_URL, {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ ...body, lang, consent: true }),
  });
  const { remaining, ...out } = await res.json().catch(() => ({ error: `${t("server_err")} (${res.status})` }));
  if (typeof remaining === "number") aiLeft = remaining;
  if (out.code === "login_required") idToken = null; // 다음에 누르면 로그인 버튼이 다시 나온다
  headLogin(); // 상단 바의 남은 횟수를 갱신한다
  if (!res.ok || out.error) throw new Error(out.error ?? `${t("server_err")} (${res.status})`);
  return out;
}

// ---------- 활동 순서 추천 ----------
$("#orderBtn").addEventListener("click", () => {
  const box = $("#orderResult");
  lastOrder = null;
  if (!WORKER_URL) return void (box.textContent = t("no_server"));
  if (!data.profile.major?.trim()) return void (box.textContent = t("order_need_major"));
  if (!data.activities.length && !data.honors.length) return void (box.textContent = t("order_need_items"));
  askConsent([`${t("s_major")}: ${data.profile.major}`, `${t("s_acts")}: ${data.activities.length}`, `${t("s_hons")}: ${data.honors.length}`], async () => {
    const actIds = data.activities.map((a) => a.id), honIds = data.honors.map((h) => h.id); // 보낸 순간의 순서를 기억한다
    const btn = $("#orderBtn");
    btn.disabled = true;
    box.textContent = t("ordering");
    try {
      const out = await callWorker({ kind: "order", major: data.profile.major, activities: data.activities, honors: data.honors });
      lastOrder = { box, out, actIds, honIds };
      showOrder(box, out, actIds, honIds);
    } catch (e) {
      box.textContent = e.message;
    } finally {
      btn.disabled = false;
    }
  });
});
// 예전(한 언어) 결과면 다른 언어 화면에서 그대로 보여 주고 그렇다고 알린다.
const oneLang = (raw) => (raw?.tr?.[lang] ? null : el("p", { className: "muted", textContent: t("ai_one_lang") }));
// 마지막 추천 결과는 메모리에만 둔다. 언어를 바꾸면 renderAll이 다시 그린다 (서버를 다시 부르지 않는다).
let lastOrder = null;
function showOrder(box, raw, actIds, honIds) {
  const out = localizeOrder(raw, lang);
  const note = (kind, i) => out.notes.find((n) => n.kind === kind && n.i === i)?.why ?? "";
  const byId = (list, id) => list.find((x) => x.id === id);
  const line = (n, title, sub, why) => el("div", { className: "crit" }, el("b", { textContent: `${n}. ${title}` }), sub ? el("span", { className: "muted", textContent: `  ${sub}` }) : null, el("div", { className: "muted", textContent: why }));
  box.replaceChildren(el("div", { className: "card" },
    el("p", { textContent: String(out.summary ?? "") }),
    oneLang(raw),
    out.injection_flags?.length ? el("div", { className: "note", textContent: t("injection") }) : null,
    out.activity_order.length ? el("h3", { textContent: `${t("act_sec")} · ${t("order_now")}` }) : null,
    ...out.activity_order.map((i, n) => {
      const a = byId(data.activities, actIds[i]);
      return line(n + 1, a ? [a.position, a.org].filter(Boolean).join(" · ") || t("empty") : "?", a ? `${totalHours(a)} ${t("order_hours_unit")} (${t("order_hours")})` : "", note("activity", i));
    }),
    out.honor_order.length ? el("h3", { textContent: `${t("hon_sec")} · ${t("order_now")}` }) : null,
    ...out.honor_order.map((i, n) => {
      const h = byId(data.honors, honIds[i]);
      return line(n + 1, h ? h.title || t("empty") : "?", h ? h.levels.join(", ") : "", note("honor", i));
    }),
    el("div", { className: "row" }, el("button", { className: "btn", textContent: t("order_apply"), onclick: () => {
      // 보낸 뒤에 추가된 항목은 맨 뒤에 그대로 둔다. 지워진 항목은 건너뛴다.
      const reorder = (list, ids, order) => {
        const picked = order.map((i) => byId(list, ids[i])).filter(Boolean);
        return [...picked, ...list.filter((x) => !picked.includes(x))];
      };
      data.activities = reorder(data.activities, actIds, out.activity_order);
      data.honors = reorder(data.honors, honIds, out.honor_order);
      save();
      renderActivities();
      renderHonors();
      lastOrder = null;
      box.replaceChildren(el("div", { className: "note", textContent: t("order_applied") }));
    } })),
    el("p", { className: "muted", textContent: t("ai_caution") })));
}

// ---------- 학교 분류 ----------
let schools = null;
let schoolsLoading = null;
// 학교 목록은 한 번만 받는다 (학교 탭, 지원 목록의 서류 요건, 카운슬러 공유 사본이 같이 쓴다).
const loadSchools = () => (schoolsLoading ??= fetch("schools.json").then((r) => r.json()).then((j) => (schools = addEstimates(j))).catch((e) => { schoolsLoading = null; throw e; }));
let schoolLimit = 50; // ponytail: 2,370행을 한 번에 그리면 느려서 50개씩. 더 커지면 가상 스크롤로.
const sv = { q: "", state: "", kind: "", field: "", fit: "", sort: "name" };
const KINDS = ["liberal_arts", "research", "doctoral", "masters", "baccalaureate", "special_arts", "special_tech", "special_business", "special_health", "special_faith", "special_tribal", "special_other", "other"];
function schoolControls() {
  $("#schoolQ").placeholder = t("search_ph");
  const states = [...new Set((schools ?? []).map((s) => s.state))].sort();
  const fill = (sel, opts, key) => {
    sel.replaceChildren(...opts.map(([v, label]) => el("option", { value: v, textContent: label })));
    sel.value = sv[key];
    sel.onchange = (e) => { sv[key] = e.target.value; schoolLimit = 50; renderSchools(); };
  };
  fill($("#schoolState"), [["", t("all_states")], ...states.map((x) => [x, x])], "state");
  fill($("#schoolKind"), [["", t("all_kinds")], ["hbcu", t("hbcu")], ...KINDS.map((x) => [x, t(`k_${x}`)])], "kind");
  fill($("#schoolField"), [["", t("all_fields")], ...SCHOOL_FIELDS.map((x) => [x, t(`field_${x}`)]), ["unreviewed", t("field_unreviewed")]], "field");
  $("#schoolField").setAttribute("aria-label", t("all_fields"));
  fill($("#schoolFit"), [["", t("all_fits")], ...["Reach", "Target", "Safety", "Unknown"].map((x) => [x, t(x)])], "fit");
  fill($("#schoolSort"), [["name", t("sort_name")], ["fit", t("sort_fit")], ["rate_asc", t("sort_rate_asc")], ["rate_desc", t("sort_rate_desc")]], "sort");
  // 고른 조건은 칩으로 보여 주고 ×로 하나씩 지운다 (정렬은 조건이 아니라 칩에서 뺀다).
  const on = [["state", "#schoolState"], ["kind", "#schoolKind"], ["field", "#schoolField"], ["fit", "#schoolFit"]].filter(([k]) => sv[k]);
  const reset = (keys) => { for (const k of keys) sv[k] = ""; schoolLimit = 50; renderSchools(); };
  $("#filterToggle").textContent = `⚙ ${t("flt_btn")}${on.length ? ` · ${on.length}` : ""} ${$("#filterPanel").hidden ? "▾" : "▴"}`;
  $("#activeChips").replaceChildren(...on.map(([k, id]) => el("span", { className: "chip" }, $(id).selectedOptions[0]?.textContent ?? sv[k],
    el("button", { type: "button", ariaLabel: t("flt_remove"), title: t("flt_remove"), textContent: "×", onclick: () => reset([k]) }))),
    ...(on.length > 1 ? [el("button", { type: "button", className: "btn ghost mini", textContent: t("flt_clear"), onclick: () => reset(on.map(([k]) => k)) })] : []));
}
$("#filterToggle").addEventListener("click", () => {
  const open = $("#filterPanel").hidden;
  $("#filterPanel").hidden = !open;
  $("#filterToggle").setAttribute("aria-expanded", String(open));
  schoolControls();
});

// 나란히 비교: 학교 행 체크박스로 2~4곳을 고르면 아래에 비교 바가 뜬다.
const CMP_MAX = 4;
const picked = new Map(); // id -> school
function paintTray() {
  const n = picked.size, count = t("cmp_count").replace("{n}", n);
  $("#cmpTray").hidden = n === 0;
  $("#cmpCount").textContent = n >= CMP_MAX ? `${count} · ${t("cmp_max")}` : n < 2 ? `${count} · ${t("cmp_more")}` : count;
  $("#cmpGo").disabled = n < 2;
  $("#cmpReset").ariaLabel = $("#cmpReset").title = t("cmp_reset");
  for (const c of document.querySelectorAll("#schoolRows input.cmp")) c.disabled = !c.checked && n >= CMP_MAX;
}
$("#cmpReset").addEventListener("click", () => { picked.clear(); for (const c of document.querySelectorAll("#schoolRows input.cmp")) c.checked = false; paintTray(); });
$("#cmpClose").addEventListener("click", () => $("#cmpDlg").close());
$("#cmpGo").addEventListener("click", () => {
  const pct = (v) => (v == null ? "–" : `${Math.round(v * 1000) / 10}%`);
  const usd = (v) => `$${v.toLocaleString("en-US")}`;
  const row = (k, v) => el("div", { className: "cmprow" }, el("span", { textContent: t(k) }), typeof v === "string" ? el("b", { textContent: v }) : v);
  $("#cmpGrid").replaceChildren(...[...picked.values()].map((sc) => {
    const r = classify(data.profile, sc), a = sc.aid ?? {};
    const cost = a.tuition_fees != null || a.room_board != null ? usd((a.tuition_fees ?? 0) + (a.room_board ?? 0)) : "–";
    const aid = a.intl_aid == null ? "–" : [t(a.intl_aid ? "aid_yes" : "aid_no"), a.intl_avg != null && `${t("aid_avg")} ${usd(a.intl_avg)}`].filter(Boolean).join(" · ");
    return el("div", { className: "cmpcard" }, el("h3", { textContent: sc.name }),
      el("div", { className: "muted", textContent: [sc.city && `${sc.city}, ${sc.state}`, sc.control && t(sc.control)].filter(Boolean).join(" · ") }),
      row("th_class", el("span", { className: `tag ${r.label}`, textContent: t(r.label) })),
      row("th_rate", sc.open_admission ? t("open_adm") : pct(sc.admit_rate)),
      row("th_sat", sc.sat25 && sc.sat75 ? `${sc.sat_approx ? "≈ " : ""}${sc.sat25}–${sc.sat75}` : "–"),
      row("th_act", sc.act25 && sc.act75 ? `${sc.act25}–${sc.act75}` : "–"),
      row("th_gpa", sc.gpa_avg != null ? String(sc.gpa_avg) : "–"),
      row("cmp_aid", aid),
      row("cmp_cost", cost),
      el("button", { type: "button", className: "btn mini", textContent: t("add_to_list"), onclick: () => { $("#cmpDlg").close(); addApp(sc.name, sc.id); } }));
  }));
  $("#cmpDlg").showModal();
});
// 학교 탭에서 바로 내 스펙을 넣으면 '내 정보'와 같이 저장되고 분류가 바로 바뀐다.
$("#mySpec").addEventListener("input", (e) => {
  if (!e.target.name) return;
  data.profile[e.target.name] = e.target.value;
  save();
  fillProfile();
  renderSchools();
});
$("#schoolQ").addEventListener("input", (e) => { sv.q = e.target.value.trim().toLowerCase(); schoolLimit = 50; renderSchools(); });
$("#schoolMore").addEventListener("click", () => { schoolLimit += 100; renderSchools(); });

// 유학생 장학금 (CDS G·H와 학교 공식 유학생 재정지원 페이지). 값이 없으면 줄을 빼고 '–'로 꾸미지 않는다.
function aidBox(a) {
  const usd = (v) => (v == null ? null : `$${v.toLocaleString("en-US")}`);
  const yn = (v) => (v == null ? null : t(v ? "aid_yes" : "aid_no"));
  const line = (k, v) => (v == null ? null : el("div", {}, el("b", { textContent: `${t(k)}: ` }), v));
  const people = (n, avg) => (n == null && avg == null ? null : [n != null && t("aid_people").replace("{n}", n.toLocaleString()), avg != null && `${t("aid_avg")} ${usd(avg)}`].filter(Boolean).join(" · "));
  return el("details", { className: "aid" }, el("summary", { textContent: t("aid_h") }),
    line("aid_cost", [usd(a.tuition_fees) && `${t("aid_tuition")} ${usd(a.tuition_fees)}`, usd(a.room_board) && `${t("aid_rb")} ${usd(a.room_board)}`].filter(Boolean).join(" · ") || null),
    line("aid_intl", [yn(a.intl_aid), people(a.intl_n, a.intl_avg)].filter(Boolean).join(" · ") || null),
    line("aid_policy", a.intl_policy && t(`aid_${a.intl_policy}`)),
    line("aid_full", yn(a.intl_full_need)),
    line("aid_merit", people(a.merit_n, a.merit_avg)),
    ...(a.merit_named ?? []).map((m) => line("aid_named", `${m.name} (${m.note})`)),
    a.aid_url ? el("a", { className: "mini", href: a.aid_url, target: "_blank", rel: "noopener", textContent: t("aid_page") }) : null,
    el("div", { className: "muted", textContent: t("aid_note").replace("{y}", a.cds_year) }));
}

async function renderSchools() {
  const body = $("#schoolRows");
  if (!schools) {
    try {
      await loadSchools();
    } catch {
      body.replaceChildren(el("tr", {}, el("td", { colSpan: 8, textContent: t("load_fail") })));
      return;
    }
  }
  schoolControls();
  for (const f of $("#mySpec").querySelectorAll("[name]")) if (document.activeElement !== f) f.value = data.profile[f.name] ?? "";
  const hasSpec = ["gpa", "sat", "act"].some((k) => Number(data.profile[k]) > 0);
  $("#specHint").textContent = t(hasSpec ? "spec_hint_on" : "spec_hint");
  const pct = (v) => (v == null ? "–" : `${Math.round(v * 1000) / 10}%`);
  const range = (a, b, approx) => (a && b ? `${approx ? "≈ " : ""}${a}–${b}` : "–");
  // 내 스펙으로 볼 때는 누구나 붙는 학교(합격률 100%·전원 입학)는 뺀다. 분류 의미가 없어서.
  const all = schools.filter((sc) => !hasSpec || !(sc.open_admission || sc.admit_rate >= 1)).map((sc) => ({ sc, r: classify(data.profile, sc) }));
  if (hasSpec) $("#specHint").textContent += " " + t("spec_excl").replace("{n}", (schools.length - all.length).toLocaleString());
  // 내 분류 요약: 누르면 그 분류만 보여 준다 (아래 '모든 분류' 선택과 같은 값).
  const count = (l) => all.filter((x) => x.r.label === l).length;
  $("#fitSum").replaceChildren(...(hasSpec ? ["Reach", "Target", "Safety", "Unknown"] : []).map((l) =>
    el("button", { ariaPressed: String(sv.fit === l), onclick: () => { sv.fit = sv.fit === l ? "" : l; schoolLimit = 50; renderSchools(); } },
      el("b", { className: `tag ${l}`, textContent: t(l) }), count(l).toLocaleString())));
  let list = all
    .filter(({ sc, r }) => (!sv.state || sc.state === sv.state) && (!sv.kind || (sv.kind === "hbcu" ? sc.hbcu : sc.kind === sv.kind)) && (!sv.fit || r.label === sv.fit) && matchesSchoolField(sc, sv.field) &&
      (!sv.q || sc.name.toLowerCase().includes(sv.q) || (sc.city ?? "").toLowerCase().includes(sv.q)));
  const FIT = { Safety: 0, Target: 1, Reach: 2, Unknown: 3 };
  if (sv.sort === "fit") list.sort((x, y) => FIT[x.r.label] - FIT[y.r.label] || (y.sc.admit_rate ?? 1) - (x.sc.admit_rate ?? 1));
  else if (sv.sort !== "name") list.sort((x, y) => (sv.sort === "rate_asc" ? 1 : -1) * ((x.sc.admit_rate ?? 1) - (y.sc.admit_rate ?? 1)));
  $("#fieldCoverage").textContent = t("field_coverage").replace("{n}", schools.filter((s) => s.fields?.length).length.toLocaleString()).replace("{total}", schools.length.toLocaleString());
  $("#schoolCount").textContent = t("school_count").replace("{n}", list.length.toLocaleString()).replace("{m}", Math.min(schoolLimit, list.length).toLocaleString());
  $("#schoolMore").hidden = list.length <= schoolLimit;
  paintTray();
  body.replaceChildren(...list.slice(0, schoolLimit).map(({ sc, r }) => el("tr", {},
    el("td", { className: "stick" }, el("input", { type: "checkbox", className: "cmp", checked: picked.has(sc.id), disabled: !picked.has(sc.id) && picked.size >= CMP_MAX, ariaLabel: `${t("cmp_pick")}: ${sc.name}`, title: t("cmp_pick"),
      onchange: (e) => { e.target.checked ? picked.set(sc.id, sc) : picked.delete(sc.id); paintTray(); } }), " ", sc.web ? el("a", { href: sc.web, target: "_blank", rel: "noopener", textContent: sc.name }) : sc.name,
      el("div", { className: "muted", textContent: [sc.city && `${sc.city}, ${sc.state}`, sc.control && t(sc.control), sc.kind && t(`k_${sc.kind}`), sc.hbcu && t("hbcu"), sc.note].filter(Boolean).join(" · ") }),
      el("div", { className: "muted", textContent: sc.fields?.length ? sc.fields.map((f) => t(`field_${f}`)).join(" · ") : t("field_unreviewed") }),
      ...(sc.fields_sources ?? []).map((url, i) => el("a", { className: "mini", href: url, target: "_blank", rel: "noopener", textContent: `${t("field_source")} ${i + 1} ↗ ` })),
      sc.aid ? aidBox(sc.aid) : null),
    el("td", { className: "num", textContent: sc.open_admission ? t("open_adm") : pct(sc.admit_rate) }),
    el("td", { className: "num", textContent: range(sc.sat25, sc.sat75, sc.sat_approx), title: sc.sat_approx ? t("sat_approx") : "" }),
    el("td", { className: "num", textContent: range(sc.act25, sc.act75) }),
    el("td", { className: "num", textContent: sc.gpa_avg ?? "–" }),
    el("td", {}, el("span", { className: `tag ${r.label}`, textContent: t(r.label) }), el("div", { className: "muted", textContent: r.reasons.map(t).join(" · ") })),
    el("td", {}, sc.source ? el("a", { href: sc.source, target: "_blank", rel: "noopener", textContent: sc.year ?? t("source") }) : el("span", { className: "muted", textContent: t("no_data") })),
    el("td", {}, el("button", { className: "btn ghost mini", textContent: t("add_to_list"), onclick: () => addApp(sc.name, sc.id) })))));
}

// ---------- 지원 목록 (D-day 카드 + 목록/보드 + 서류 체크리스트 통합) ----------
let appsView = "list";
const openApps = new Set();
let focusAppId = null;

function addApp(school = "", schoolId = "") {
  const a = newApp(school, schoolId);
  data.apps.push(a);
  if (!school) { openApps.add(a.id); focusAppId = a.id; }
  save();
  showTab("apps");
}
$("#addApp").addEventListener("click", () => addApp());
$("#appsViewSeg").addEventListener("click", (e) => {
  const b = e.target.closest("[data-view]");
  if (!b) return;
  appsView = b.dataset.view;
  for (const x of document.querySelectorAll("#appsViewSeg button")) x.setAttribute("aria-pressed", String(x === b));
  renderApps();
});

function appCardEl(a) {
  const sc = findSchool(schools, a), reqs = sc?.reqs;
  const known = reqs && Object.entries(reqs).some(([k, v]) => v != null && k !== "source_url" && k !== "as_of");
  const p = appProgress(a, data.essays, sc);
  const name = (e, n) => e.title || e.prompt.slice(0, n) || t("new_essay");
  const left = [...p.missing.map((k) => t(`ck_${k}`)), ...p.suppLeft.map((e) => `${t("tr_supp")}: ${name(e, 40)}`)];
  const n = daysUntil(a.deadline), live = a.status === "prep";
  const cls = !live ? "done" : n != null && n <= 7 ? "hot" : n != null && n <= 30 ? "soon" : "";
  const badgeTxt = live ? (dday(a.deadline) || "–") : t(`st_${a.status}`);
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 100;
  const isOpen = openApps.has(a.id);
  const titleB = el("b", { textContent: a.school || t("school_ph") });
  const subTxt = el("small", { textContent: `${a.round === "other" ? t("round_other") : a.round} · ${a.deadline || t("apps_dl_none")}` });
  const nextTxt = p.ready ? t("tr_ready") : `${t("apps_next_todo")}: ${left[0]}${left.length > 1 ? ` (+${left.length - 1})` : ""}`;

  let drawer = null;
  if (isOpen) {
    const row = ({ k }) => el("div", { className: "ckrow" },
      el("span", { textContent: t(`ck_${k}`) }),
      select(CHECK_STATES, a.checks[k], (e) => { a.checks[k] = e.target.value; save(); renderApps(); }, (o) => t(`cs_${o}`)));
    const group = (need, h) => { const list = p.items.filter((i) => i.need === need); return list.length ? [el("h4", { textContent: h }), el("div", { className: "ckgrid" }, ...list.map(row))] : []; };
    const src = /^https:\/\//.test(reqs?.source_url ?? "") && el("a", { className: "mini", href: reqs.source_url, target: "_blank", rel: "noopener", textContent: `${t("tr_src")}${reqs.as_of ? ` (${t("tr_asof")} ${reqs.as_of})` : ""} ↗` });
    const supps = p.supps.map((e) => el("label", { className: "check" },
      el("input", { type: "checkbox", checked: e.done, onchange: (ev) => { e.done = ev.target.checked; save(); renderEssays(); renderApps(); } }),
      el("span", { textContent: `${name(e, 60)} · ${t(e.done ? "es_done" : e.text.trim() ? "es_draft" : "es_planned")}` })));
    const addSupp = el("button", { className: "btn ghost mini", textContent: t("tr_add_supp"), disabled: !a.school.trim(), onclick: () => {
      data.essays.push({ id: crypto.randomUUID(), kind: "supplement", title: "", college: a.school.trim(), prompt: "", text: "", done: false, resolved: [], lastEval: null });
      save(); renderEssays(); renderApps();
    } });
    const schoolInput = el("input", {
      value: a.school, placeholder: t("school_ph"),
      oninput: (e) => { a.school = e.target.value; a.schoolId = ""; titleB.textContent = a.school || t("school_ph"); save(); },
      onchange: () => renderApps(),
    });
    if (focusAppId === a.id) schoolInput.dataset.focus = a.id;
    drawer = el("div", { className: "app-drawer" },
      el("div", { className: "app-edit" },
        el("div", {}, el("label", { textContent: t("th_school") }), schoolInput),
        el("div", {}, el("label", { textContent: t("th_round") }), select(ROUNDS, a.round, (e) => { a.round = e.target.value; save(); renderApps(); }, (o) => (o === "other" ? t("round_other") : o))),
        el("div", {}, el("label", { textContent: t("th_deadline") }), el("input", { type: "date", value: a.deadline, onchange: (e) => { a.deadline = e.target.value; save(); renderApps(); } })),
        el("div", {}, el("label", { textContent: t("th_status") }), select(STATUSES, a.status, (e) => { a.status = e.target.value; save(); renderApps(); }, (o) => t(`st_${o}`))),
        el("button", { type: "button", className: "btn ghost mini", textContent: t("del"), onclick: () => { data.apps = data.apps.filter((x) => x !== a); openApps.delete(a.id); save(); renderApps(); } })),
      known ? src : el("p", { className: "muted", textContent: t("tr_generic") }),
      ...group("required", t("tr_req")), ...group("optional", t("tr_opt")),
      el("p", { className: "muted", textContent: t("tr_aid_hint") }),
      el("p", { className: "muted", textContent: p.supps.length ? t("tr_supp_h") : t("tr_no_supp") }),
      ...supps, addSupp);
  }

  return el("div", { className: "app-card" },
    el("div", { className: "app" },
      el("div", { className: "nm" }, titleB, subTxt),
      el("span", { className: `dd ${cls}`, textContent: badgeTxt }),
      el("div", { className: "pg" },
        el("div", { className: "bar6" }, el("i", { style: `width:${pct}%` })),
        el("em", { textContent: `${p.done} / ${p.total}` }),
        el("small", { textContent: nextTxt })),
      el("button", { type: "button", className: "btn ghost mini act", textContent: t(isOpen ? "apps_close_btn" : "apps_open_btn"), ariaExpanded: String(isOpen),
        onclick: () => { isOpen ? openApps.delete(a.id) : openApps.add(a.id); renderApps(); } })),
    drawer);
}

function renderApps() {
  if (!schools && data.apps.length) loadSchools().then(() => tab === "apps" && renderApps(), () => {});
  $("#appsViewSeg").setAttribute("aria-label", t("apps_view_aria"));
  const { ready, total } = readyCount(data.apps, data.essays, schools);
  $("#trackTotal").textContent = total ? t("tr_total").replace("{r}", ready).replace("{n}", total) : "";
  const box = $("#appView");
  if (!data.apps.length) {
    box.replaceChildren(el("div", { className: "fempty" },
      el("b", { textContent: t("apps_empty_h") }),
      el("span", { textContent: t("apps_empty_p") }),
      el("div", { className: "row" },
        el("button", { type: "button", className: "btn mini", textContent: `+ ${t("add_school")}`, onclick: () => addApp() }),
        el("button", { type: "button", className: "btn ghost mini", textContent: t("apps_browse"), onclick: () => showTab("schools") }))));
    return;
  }
  const byDl = [...data.apps].sort((a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999"));
  if (appsView === "list") {
    const ordered = [...byDl.filter((a) => a.status === "prep"), ...byDl.filter((a) => a.status !== "prep")];
    box.replaceChildren(el("div", { className: "cards" }, ...ordered.map(appCardEl)));
  } else {
    const cols = [
      { key: "board_prep", match: (a) => a.status === "prep" },
      { key: "board_sent", match: (a) => a.status === "submitted" || a.status === "waiting" },
      { key: "board_done", match: (a) => ["admitted", "denied", "waitlist"].includes(a.status) },
    ];
    box.replaceChildren(el("div", { className: "board" }, ...cols.map((c) => {
      const list = byDl.filter(c.match);
      return el("div", { className: "col" },
        el("h4", {}, t(c.key), el("span", { textContent: String(list.length) })),
        ...list.map(appCardEl));
    })));
  }
  if (focusAppId) {
    const inp = box.querySelector(`input[data-focus="${focusAppId}"]`);
    focusAppId = null;
    inp?.focus();
  }
}

// ---------- 에세이 ----------
function renderEssays() {
  $("#esEmpty").hidden = data.essays.length > 0;
  $("#essayList").replaceChildren(...data.essays.map(essayCard));
}
function addNewEssay(preset = {}) {
  data.essays.push({ id: crypto.randomUUID(), kind: "", title: "", college: "", prompt: "", text: "", done: false, resolved: [], lastEval: null, ...preset });
  save();
  renderEssays();
}
$("#addEssay").addEventListener("click", () => addNewEssay());
for (const b of document.querySelectorAll("#esEmpty [data-tpl]")) {
  b.addEventListener("click", () => {
    const k = b.dataset.tpl;
    if (k === "ps") addNewEssay({ kind: "ps" });
    else if (k === "why") addNewEssay({ kind: "supplement", title: "Why Us" });
    else addNewEssay({ kind: "supplement", title: t("tpl_act_title") });
  });
}

function essayCard(es) {
  const count = el("span", { className: "muted" });
  const title = el("b", {});
  const refresh = () => {
    const w = wordCheck(es);
    count.textContent = w.limit
      ? `${w.n} / ${w.limit} ${t("words")} (${t(w.src)})${w.over ? ` · ${w.n - w.limit} ${t("wc_over")}` : ""}`
      : `${w.n} ${t("words")}`;
    count.style.color = w.over ? "var(--reach)" : "";
    title.textContent = es.title || es.college || t("new_essay");
  };
  refresh();
  const result = el("div");
  const field = (k, tag, props) => el(tag, { ...props, value: es[k], oninput: (e) => { es[k] = e.target.value; refresh(); save(); } });
  const added = el("span", { className: "muted" });
  // Supplement에 학교 이름이 있으면 지원 목록에 없을 때만 넣는다. 입력 중 글자마다가 아니라 입력을 마쳤을 때.
  const syncApp = () => {
    if (essayKind(es) !== "supplement" || !addAppOnce(data.apps, es.college)) return;
    save();
    added.textContent = t("e_app_added").replace("{s}", es.college.trim());
  };
  const college = field("college", "input", { onchange: syncApp });
  const kind = select(ESSAY_KINDS, essayKind(es), (e) => { es.kind = e.target.value; refresh(); save(); syncApp(); }, (o) => t(`ek_${o}`));
  if (es.lastEval) showEval(result, es.lastEval, es.text, es);
  const evalBtn = el("button", { className: "btn", textContent: t("eval_btn"), onclick: () => {
    if (!WORKER_URL) return void (result.textContent = t("no_server"));
    if (es.text.trim().length < 50) return void (result.textContent = t("need_essay"));
    askConsent([
      `${t("s_essay")} · ${t(`ek_${essayKind(es)}`)} (${wordCheck(es).n} ${t("words")})`,
      es.prompt.trim() ? t("s_prompt") : t("s_noprompt"),
      `${t("s_college")}: ${es.college.trim() || t("none")}`,
    ], async () => {
      evalBtn.disabled = true;
      result.textContent = t("evaluating");
      try {
        es.lastEval = { ...(await callWorker({ kind: "essay", essay_kind: essayKind(es), essay: es.text, prompt: es.prompt, college: es.college })), at: new Date().toISOString() };
        es.resolved = [];
        save();
        showEval(result, es.lastEval, es.text, es);
      } catch (e) {
        result.textContent = e.message;
      } finally {
        evalBtn.disabled = false;
      }
    });
  } });
  return el("div", { className: "card" },
    title,
    el("div", { className: "grid" },
      el("div", {}, el("label", { textContent: t("e_title") }), field("title", "input", { placeholder: t("e_title_ph") })),
      el("div", {}, el("label", { textContent: t("e_college") }), college)),
    el("label", { textContent: t("e_kind") }), kind, added,
    el("label", { className: "check" }, el("input", { type: "checkbox", checked: es.done === true, onchange: (e) => { es.done = e.target.checked; save(); } }), el("span", { textContent: t("e_done") })),
    el("label", { textContent: t("e_prompt") }), field("prompt", "textarea", { placeholder: t("e_prompt_ph"), style: "min-height:60px" }),
    el("label", { textContent: t("e_text") }), field("text", "textarea", { style: "min-height:220px", maxLength: 8000 }),
    el("div", { className: "row" }, evalBtn, count,
      el("button", { className: "btn ghost", textContent: t("del"), onclick: async () => { if (await ask(t("del_essay_q"), t("del"))) { data.essays = data.essays.filter((x) => x !== es); save(); renderEssays(); } } })),
    result);
}

// 인용 + 몇 번째 문단인지(서버가 원문에서 찾은 위치) + 원문에 없으면 경고.
const quoteText = (q) => `${Number.isInteger(q.para) ? `[${t("para")} ${q.para}] ` : ""}"${String(q.quote ?? "")}"`;

function showEval(box, raw, essayText = "", es = null) {
  const ev = localizeEval(raw, lang);
  const crit = Array.isArray(ev.criteria) ? ev.criteria : [];
  const flags = Array.isArray(ev.red_flags) ? ev.red_flags : [];
  const notes = Array.isArray(ev.line_notes) ? ev.line_notes : [];
  const resolved = new Set(Array.isArray(es?.resolved) ? es.resolved : []);
  const state = { filter: null, tab: "open", active: null };

  const items = [
    ...crit.map((c, i) => {
      const ck = CRIT_KEY[c.name] ?? null;
      const sc = Number(c.score) || 0;
      return {
        uid: `crit:${i}`, critKey: ck, tone: highlightTone(sc).tone,
        title: `${t(ck ?? String(c.name))} ${sc}/20`,
        tag: sc >= 12 ? t("ev_good_tag") : t("ev_fix_tag"),
        quote: c.quote, para: c.para, quoteFound: c.quote_found !== false,
        lines: [`${t("why")}: ${String(c.why ?? "")}`, `${t("fix")}: ${String(c.fix ?? "")}`],
      };
    }),
    ...notes.map((n, i) => ({
      uid: `note:${i}`, critKey: null, tone: "nb-b2",
      title: t("line_notes"), tag: t("ev_fix_tag"),
      quote: n.quote, para: n.para, quoteFound: n.quote_found !== false,
      lines: [`${t("issue")}: ${String(n.issue ?? "")}`, `${t("direction")}: ${String(n.direction ?? "")}`],
    })),
    ...flags.map((f, i) => ({
      uid: `flag:${i}`, critKey: null, tone: "nb-b3",
      title: `⚠ ${t(`rf_${f.code}`)}`, tag: t("ev_flag_tag"),
      quote: f.quote, para: f.para, quoteFound: f.quote_found !== false,
      lines: [],
    })),
  ];
  const byUid = new Map(items.map((x) => [x.uid, x]));

  const hl = essayText ? buildHighlights(essayText, ev) : { segments: [], matched: 0 };
  const labelOf = (tgt) => {
    const x = byUid.get(`${tgt.kind}:${tgt.idx}`);
    return x ? x.title : tgt.label;
  };
  const spanList = [];
  const paperText = el("p", { className: "nb-text", lang: "en" },
    ...(hl.matched > 0
      ? hl.segments.map((seg) => {
          if (!seg.tone) return document.createTextNode(seg.text);
          const uids = seg.targets.map((tgt) => `${tgt.kind}:${tgt.idx}`);
          const crits = seg.targets.map((tgt) => byUid.get(`${tgt.kind}:${tgt.idx}`)?.critKey).filter(Boolean);
          const sp = el("span", {
            className: `nb-hl ${seg.tone}`,
            role: "button",
            tabIndex: 0,
            title: seg.targets.map(labelOf).join(" · "),
            textContent: seg.text,
            onclick: () => {
              const first = uids.find((u) => !state.filter || byUid.get(u)?.critKey === state.filter) ?? uids[0];
              if (first) pick(first, "text");
            },
            onkeydown: (e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              const first = uids.find((u) => !state.filter || byUid.get(u)?.critKey === state.filter) ?? uids[0];
              if (first) pick(first, "text");
            },
          });
          sp.dataset.uids = uids.join(",");
          sp.dataset.crits = crits.join(",");
          spanList.push({ sp, uids, crits });
          return sp;
        })
      : [document.createTextNode(essayText || "")]));

  const chipsBox = el("div", { className: "fchips", role: "group", ariaLabel: t("ev_crit_aria") });
  const chipBtns = [["ev_all", null], ...Object.values(CRIT_KEY).map((k) => [k, k])].map(([labelKey, k]) => {
    const b = el("button", { type: "button", textContent: t(labelKey), ariaPressed: String(k === null),
      onclick: () => { state.filter = k; sync(); } });
    b.dataset.crit = k ?? "";
    return b;
  });
  chipsBox.replaceChildren(...chipBtns);

  const openN = el("span");
  const doneN = el("span");
  const tabOpen = el("button", { type: "button", role: "tab", ariaSelected: "true", onclick: () => { state.tab = "open"; sync(); } }, t("ev_tab_open"), " ", openN);
  const tabDone = el("button", { type: "button", role: "tab", ariaSelected: "false", onclick: () => { state.tab = "done"; sync(); } }, t("ev_tab_done"), " ", doneN);
  const notesBox = el("div", { className: "fnotes" });

  function sync() {
    for (const b of chipBtns) b.setAttribute("aria-pressed", String((b.dataset.crit || null) === state.filter));
    tabOpen.setAttribute("aria-selected", String(state.tab === "open"));
    tabDone.setAttribute("aria-selected", String(state.tab === "done"));
    for (const { sp, uids, crits } of spanList) {
      sp.classList.toggle("dim", Boolean(state.filter) && !crits.includes(state.filter));
      sp.classList.toggle("on", Boolean(state.active) && uids.includes(state.active));
      sp.classList.toggle("res", uids.length > 0 && uids.every((u) => resolved.has(u)));
    }
    const openCnt = items.filter((x) => !resolved.has(x.uid)).length;
    openN.textContent = String(openCnt);
    doneN.textContent = String(resolved.size);
    const list = items.filter((x) => (!state.filter || x.critKey === state.filter) && (state.tab === "done") === resolved.has(x.uid));
    if (!list.length) {
      notesBox.replaceChildren(el("div", { className: "alldone" },
        el("b", { textContent: t(state.tab === "open" ? "ev_empty_open_h" : "ev_empty_done_h") }),
        document.createTextNode(t(state.tab === "open" ? "ev_empty_open_p" : "ev_empty_done_p"))));
      return;
    }
    notesBox.replaceChildren(...list.map((x) => {
      const card = el("div", { className: `fnote${state.active === x.uid ? " on" : ""}`, onclick: () => pick(x.uid, "note") },
        el("div", { className: "top" },
          el("i", { className: x.tone, ariaHidden: "true" }),
          el("b", { textContent: x.title }),
          el("span", { textContent: x.tag })),
        x.quote ? el("q", { textContent: quoteText(x) }) : null,
        x.quote && !x.quoteFound ? el("div", { className: "muted", style: "font-size:11.5px;margin-bottom:4px", textContent: t("quote_missing") }) : null,
        ...x.lines.map((line) => el("p", { textContent: line })),
        es ? el("div", { className: "fnote-row" },
          el("button", {
            type: "button", className: "btn ghost mini",
            textContent: t(resolved.has(x.uid) ? "ev_reopen" : "ev_resolve"),
            onclick: (e) => {
              e.stopPropagation();
              resolved.has(x.uid) ? resolved.delete(x.uid) : resolved.add(x.uid);
              es.resolved = [...resolved];
              if (state.active === x.uid) state.active = null;
              save();
              sync();
            },
          })) : null);
      card.dataset.uid = x.uid;
      return card;
    }));
  }

  function pick(uid, from) {
    state.active = state.active === uid ? null : uid;
    const item = byUid.get(uid);
    if (from === "text" && state.active && item) {
      if (resolved.has(uid) !== (state.tab === "done")) state.tab = resolved.has(uid) ? "done" : "open";
      if (state.filter && item.critKey !== state.filter) state.filter = null;
    }
    sync();
    if (!state.active) return;
    if (from === "note") {
      const hit = spanList.find(({ uids }) => uids.includes(uid))?.sp;
      if (hit) {
        hit.scrollIntoView({ block: "center", behavior: "smooth" });
        hit.classList.remove("nb-flash");
        void hit.offsetWidth;
        hit.classList.add("nb-flash");
      }
    } else if (from === "text") {
      const card = notesBox.querySelector(`.fnote[data-uid="${uid}"]`);
      card?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  const totalScore = Math.min(100, Math.max(0, Number(ev.total) || 0));
  const paperExtras = [
    hl.matched === 0 && essayText ? el("p", { className: "muted", style: "font-size:12px", textContent: t("ev_no_hl") }) : null,
    hl.matched > 0 ? el("p", { className: "muted", style: "margin:12px 0 0;font-size:12px", textContent: t("eval_hl_hint") }) : null,
    ev.essay_type ? el("div", { className: "muted", style: "font-size:12.5px", textContent: `${t("essay_type")}: ${t(`et_${ev.essay_type}`)}` }) : null,
    Array.isArray(ev.prompt_parts) && ev.prompt_parts.length
      ? el("div", {}, el("b", { style: "font-size:13px", textContent: t("prompt_check") }),
          ...ev.prompt_parts.map((p) => el("div", { style: "font-size:13px", textContent: `${p.answered === true ? "✓" : t("not_answered")} ${String(p.part ?? "")}` })))
      : null,
    Array.isArray(ev.injection_flags) && ev.injection_flags.length ? el("div", { className: "note", textContent: t("injection") }) : null,
    el("p", { className: "muted", style: "font-size:12px;margin:0", textContent: t("ai_caution") }),
  ].filter(Boolean);

  const paper = el("article", { className: "paper" },
    el("div", { className: "nb-meta" },
      el("span", { textContent: t("eval_hl_title") }),
      el("div", { className: "nb-scale", ariaHidden: "true" },
        el("span", { textContent: t("nb_scale_good") }),
        ...["nb-y3", "nb-y2", "nb-y1", "nb-b1", "nb-b2", "nb-b3"].map((cls) => el("i", { className: cls })),
        el("span", { textContent: t("nb_scale_bad") }))),
    paperText,
    paperExtras.length ? el("div", { className: "paper-extra" }, ...paperExtras) : null);

  const panel = el("aside", { className: "panel", ariaLabel: t("ev_panel_aria") },
    el("div", { className: "p-head" },
      el("div", { className: "score" },
        el("b", { textContent: String(totalScore) }),
        el("span", { textContent: `/ 100${ev.at ? ` · ${String(ev.at).slice(0, 10)} ${t("evaluated")}` : ""}` })),
      el("div", { className: "bar6" }, el("i", { style: `width:${totalScore}%` })),
      el("p", { className: "p-sum", textContent: String(ev.summary ?? ev.summary_ko ?? "") }),
      oneLang(raw),
      chipsBox),
    el("div", { className: "ptabs", role: "tablist" }, tabOpen, tabDone),
    notesBox);

  sync();
  box.replaceChildren(el("div", { className: "ed" }, paper, panel));
}

// ---------- 백업 ----------
$("#exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = el("a", { href: URL.createObjectURL(blob), download: `college-app-backup-${new Date().toISOString().slice(0, 10)}.json` });
  a.click();
  URL.revokeObjectURL(a.href);
});
$("#importFile").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    if (await applyBackup(await file.text())) $("#backupMsg").textContent = t("imported");
  } catch (err) {
    $("#backupMsg").textContent = `${t("import_fail")}: ${err.message}`;
  }
});
async function applyBackup(text) {
  const next = loadData(text);
  if (!(await ask(t("import_q"), t("import")))) return false;
  data = { ...next, ageOk: true, consent: data.consent, lang };
  lastOrder = null;
  save();
  renderAll();
  return true;
}

// ---------- 서버 저장 (Cloudflare D1) ----------
// 로그인하면 내 노트를 서버에서 불러오고, 고칠 때마다 묶어서 서버에 저장한다. 이 브라우저(localStorage)에도 그대로 남는다.
// 서버는 Google 로그인 토큰으로 본인만 읽고 쓰게 한다. rev = 서버 쪽 고친 횟수. 다른 기기가 먼저 고쳤으면 덮어쓰지 않는다.
const GOOGLE_CLIENT_ID = "401240295166-diputek84ej3rfmap47n040jfmvoc6gn.apps.googleusercontent.com";
const SYNC_DELAY = 15000; // 마지막 수정 뒤 15초 동안 더 고치지 않으면 저장 (하루 저장 횟수 아끼기)
let gdLoading = null, gdHint;
const gdScript = () => (gdLoading ??= new Promise((ok, no) => {
  document.head.append(el("script", { src: "https://accounts.google.com/gsi/client", onload: ok, onerror: () => { gdLoading = null; no(new Error(t("gd_noscript"))); } }));
}));
const cloudMsg = (m) => ($("#cloudMsg").textContent = m);
// 무엇이 저장/로드됐는지 보이게: 활동·수상·지원 학교·에세이 개수
const gdCount = (d) => t("gd_n").replace("{a}", d.activities.length).replace("{h}", d.honors.length).replace("{p}", d.apps.length).replace("{e}", d.essays.length);
// sub = 이 브라우저 자료를 마지막으로 맞춘 Google 계정 번호, rev = 그때 서버 rev, savedAt = 그때 자료의 저장 시각
const SYNC_KEY = "college-app.sync";
let sync = { sub: "", rev: 0, savedAt: "" };
try { sync = { ...sync, ...JSON.parse(localStorage.getItem(SYNC_KEY)) }; } catch {}
const saveSync = () => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(sync)); } catch {} };
try { localStorage.removeItem("college-app.gdsync"); } catch {} // 예전 드라이브 동기화 설정

async function dataCall(body) {
  if (!signedIn()) throw Object.assign(new Error(t("cloud_login")), { code: "login_required" });
  const res = await fetch(WORKER_URL, { method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ kind: "data", lang, ...body }) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(out.error || `${t("server_err")} (${res.status})`), { code: out.code, status: res.status, out });
  return out;
}
// 공유 중인 클래스가 있으면 저장할 때 카운슬러 사본도 같이 보낸다 (서버가 멤버십을 다시 확인한다).
async function cloudPush() {
  if (!data.savedAt) { data.savedAt = new Date().toISOString(); save(false); }
  const savedAt = data.savedAt;
  const share = myClasses.length ? { snapshot: await snapshot(), codes: myClasses.map((c) => c.code) } : {};
  const r = await dataCall({ op: "put", rev: sync.rev, doc: data, ...share });
  sync.rev = r.rev;
  sync.savedAt = savedAt;
  saveSync();
  cloudMsg(`${t("cloud_saved")}: ${gdCount(data)} (${new Date(r.updatedAt).toLocaleString(lang)})`);
  headLogin();
}
// 묶음 전송. 탭을 숨기거나 닫으면 바로 보낸다.
let cloudTimer, cloudBusy = false;
function cloudQueue(now = false) {
  if (!cloudSub || data.savedAt === sync.savedAt) return;
  clearTimeout(cloudTimer);
  cloudTimer = setTimeout(async () => {
    if (connecting) return cloudQueue();
    if (!signedIn()) { cloudMsg(t("cloud_paused")); return headLogin(); } // 로그인은 클릭 없이 다시 못 한다
    if (cloudBusy) return cloudQueue();
    cloudBusy = true;
    try { await cloudPush(); }
    catch (err) {
      if (err.code === "conflict") { cloudSub = ""; needClick = true; cloudMsg(t("cloud_conflict")); headLogin(); }
      else cloudMsg(`${t("gd_fail")}: ${err.message}`);
    }
    cloudBusy = false;
    if (data.savedAt !== sync.savedAt) cloudQueue(); // 보내는 동안 또 고쳤다
  }, now ? 0 : SYNC_DELAY);
}
addEventListener("visibilitychange", () => document.visibilityState === "hidden" && cloudQueue(true));

// ---------- 로그인하면 서버와 맞추기 ----------
let cloudSub = "", connecting = false, needClick = false;
const when = (iso) => (iso ? new Date(iso).toLocaleString(lang) : t("sync_unknown"));
// 두 버튼 중 하나를 고르게 한다. 0 / 1, 닫으면 null. h = 제목 ("" 이면 숨김)
function choose(q, lines, a, b, h = t("sync_h")) {
  const d = $("#syncAsk");
  $("#syncH").textContent = h;
  $("#syncQ").textContent = q;
  $("#syncWhat").replaceChildren(...lines.map((l) => el("li", { textContent: l })));
  $("#syncA").textContent = a;
  $("#syncB").textContent = b;
  return new Promise((ok) => {
    const pick = (v) => () => { d.onclose = null; d.close(); ok(v); };
    $("#syncA").onclick = pick(0);
    $("#syncB").onclick = pick(1);
    d.onclose = () => ok(null);
    d.showModal();
  });
}
// confirm() 대신: 같은 창으로 '확인 / 취소'를 묻는다
const ask = async (q, ok) => (await choose(q, [], ok, t("cancel"), "")) === 0;
function takeRemote(next) {
  const was = roleOf(data);
  data = { ...next, ageOk: true, consent: data.consent, lang };
  lastOrder = null;
  save(false);
  renderAll();
  if (roleOf(data) !== was) showTab(homeTab(roleOf(data))); // 다른 기기에서 고른 역할로 연다
}
// 서버 자료와 이 기기 자료를 비교해 무엇을 할지 정한다 (syncPlan: 묻지 않고 덮어쓰지 않는다).
async function cloudConnect(sub) {
  if (connecting) return;
  connecting = true;
  needClick = false;
  headLogin();
  try {
    cloudMsg(t("gd_working"));
    const r = await dataCall({ op: "get" });
    const remote = r.doc ? loadData(JSON.stringify(r.doc)) : null;
    let plan = syncPlan({ local: data, drive: remote, localSub: sync.sub, sub, syncedAt: sync.savedAt });
    const here = `${t("sync_here")}: ${gdCount(data)} · ${when(data.savedAt)}`;
    const there = remote && `${t("sync_drive")}: ${gdCount(remote)} · ${when(remote.savedAt || r.updatedAt)}`;
    if (plan === "switch") {
      const c = await choose(t("sync_switch_q"), [here, there ?? `${t("sync_drive")}: ${t("cloud_none")}`], t("sync_switch_load"), t("sync_switch_keep"));
      if (c !== 0) { needClick = true; return cloudMsg(t("sync_kept_sep")); }
      plan = remote ? "load" : "fresh";
    }
    if (plan === "ask") {
      const c = await choose(t("sync_ask_q"), [here, there], t("sync_keep_drive"), t("sync_keep_here"));
      if (c === null) { needClick = true; return cloudMsg(t("sync_later")); }
      plan = c === 0 ? "load" : "upload";
    }
    if (plan === "load" || plan === "same") takeRemote(remote);
    if (plan === "fresh") takeRemote(loadData(null));
    // upload: 서버의 지금 rev 위에 이 기기 자료를 올린다. 그 밖에는 이 기기와 서버가 같아졌다.
    sync = { sub, rev: r.rev, savedAt: plan === "upload" ? "" : data.savedAt };
    saveSync();
    cloudSub = sub;
    if (plan === "upload") await cloudPush();
    else cloudMsg(`${t(plan === "load" ? "sync_loaded" : "sync_on")}: ${gdCount(data)}`);
  } catch (err) {
    needClick = true; // 실패: 위쪽에 '다시 연결' 버튼을 보인다
    cloudMsg(`${t("gd_fail")}: ${err.message}`);
  } finally {
    connecting = false;
    headLogin();
  }
}
$("#cloudNow").addEventListener("click", async () => {
  if (!signedIn()) return cloudMsg(t("cloud_login"));
  if (!cloudSub) return cloudConnect(jwt(idToken).sub);
  try { await cloudPush(); } catch (err) { if (err.code === "conflict") { cloudSub = ""; return cloudConnect(jwt(idToken).sub); } cloudMsg(`${t("gd_fail")}: ${err.message}`); }
});
// 서버에 있는 내 자료(노트, 카운슬러 공유 사본, 클래스 멤버십)를 모두 지운다. 이 기기 자료는 남긴다.
$("#cloudDel").addEventListener("click", async () => {
  if (!signedIn()) return cloudMsg(t("cloud_login"));
  if (!(await ask(t("cloud_del_q"), t("cloud_del")))) return;
  try {
    clearTimeout(cloudTimer);
    await dataCall({ op: "delete" });
    cloudSub = "";
    needClick = true; // 다시 누르기 전에는 올리지 않는다
    sync = { sub: "", rev: 0, savedAt: "" };
    saveSync();
    myClasses = [];
    renderClass();
    cloudMsg(t("cloud_deleted"));
  } catch (err) { cloudMsg(`${t("gd_fail")}: ${err.message}`); }
  headLogin();
});

// ---------- 예전 구글 드라이브 백업 가져오기 (한 번만) ----------
// 예전 버전은 내 드라이브의 앱 전용 숨김 폴더(appDataFolder)에 백업했다. 그 파일을 한 번 읽어 와 이 노트에 넣는다. 쓰지 않는다.
const GD_FILE = "college-app-backup.json";
const GD_API = "https://www.googleapis.com";
function gdAuth() {
  return new Promise((ok, no) => {
    google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: `${GD_API}/auth/drive.appdata`,
      ...(gdHint && { login_hint: gdHint }),
      callback: (r) => (r.error ? no(new Error(r.error)) : ok(r.access_token)),
      error_callback: (e) => no(new Error(e.type === "popup_closed" ? t("gd_cancel") : e.type === "popup_failed_to_open" ? t("gd_blocked") : e.message || e.type)),
    }).requestAccessToken({ prompt: "" });
  });
}
$("#gdLoad").addEventListener("click", async () => {
  const b = $("#gdLoad");
  b.disabled = true;
  try {
    await gdScript();
    const tok = await gdAuth();
    const get = async (u) => { const r = await fetch(GD_API + u, { headers: { Authorization: `Bearer ${tok}` } }); if (!r.ok) throw new Error(`Google ${r.status}`); return r; };
    cloudMsg(t("gd_working"));
    const f = (await (await get(`/drive/v3/files?spaces=appDataFolder&orderBy=modifiedTime desc&fields=files(id,modifiedTime)&q=${encodeURIComponent(`name='${GD_FILE}'`)}`)).json()).files[0];
    if (!f) cloudMsg(t("gd_none"));
    else if (await applyBackup(await (await get(`/drive/v3/files/${f.id}?alt=media`)).text())) cloudMsg(`${t("imported").replace(/\.$/, "")}: ${gdCount(data)} (${t("gd_when")} ${when(f.modifiedTime)})`);
    else cloudMsg(t("gd_kept"));
    google.accounts.oauth2.revoke(tok, () => {}); // 한 번 읽고 드라이브 권한을 바로 돌려준다
  } catch (err) { cloudMsg(`${t("gd_fail")}: ${err.message}`); }
  b.disabled = false;
});
// ---------- 카운슬러 클래스 ----------
// Worker KV에는 멤버십(코드·이메일)만 있다. 학생 공유 사본(동의 화면에 적은 것만)은 서버 D1에 클래스마다 하나 있고,
// 학생이 서버에 저장할 때마다 같이 바뀐다. 카운슬러는 자기 클래스 학생의 사본만 서버에서 읽는다.
let myClasses = [], myInvites = [], coClasses = null;
const roster = {}; // 학생 이메일 → 사본 | { error }
const clMsg = (m) => ($("#clMsg").textContent = m);
const coMsg = (m) => ($("#coMsg").textContent = m);
const CL_ERR = { wrong_role: "cl_wrong_role", not_found: "cl_not_found", too_many: "cl_too_many", email_required: "cl_email_req", forbidden: "cl_forbidden", login_required: "cl_login" };
async function classCall(body) {
  if (!signedIn()) throw new Error(t("cl_login"));
  const res = await fetch(WORKER_URL, { method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ kind: "class", lang, ...body }) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(CL_ERR[out.code] ? t(CL_ERR[out.code]) : out.error || `${t("server_err")} (${res.status})`);
  return out;
}
async function loadMine() {
  try {
    [myClasses, myInvites] = await Promise.all([classCall({ op: "mine" }).then((r) => r.classes), classCall({ op: "invites" }).then((r) => r.invites)]);
  } catch { myClasses = []; myInvites = []; }
  renderClass();
}
// 사본의 서류 요건은 학교 목록으로 계산한다. 목록을 못 받으면 기본 목록으로 보낸다.
const snapshot = async () => { await loadSchools().catch(() => {}); return buildSnapshot(data, jwt(idToken).email, new Date(), schools); };
function askJoin(c) {
  $("#clWho").textContent = t("cl_consent").replace("{e}", c.counselor).replace("{c}", c.name);
  $("#clOk").checked = false;
  $("#clGo").disabled = true;
  $("#clGo").onclick = () => { $("#joinAsk").close(); joinClass(c); };
  $("#joinAsk").showModal();
}
$("#clOk").addEventListener("change", (e) => ($("#clGo").disabled = !e.target.checked));
$("#clCancel").addEventListener("click", () => $("#joinAsk").close());
// 가입: 동의한 뒤 첫 사본을 같이 보낸다. 그다음부터는 서버에 저장할 때마다 사본도 바뀐다.
async function joinClass(c) {
  try {
    clMsg(t("gd_working"));
    await classCall({ op: "join", code: c.code, snapshot: await snapshot() });
    myClasses = [...myClasses.filter((x) => x.code !== c.code), c];
    myInvites = myInvites.filter((x) => x.code !== c.code);
    clMsg(t("cl_joined").replace("{c}", c.name));
  } catch (e) { clMsg(`${t("gd_fail")}: ${e.message}`); }
  renderClass();
}
// 나가기: 서버가 사본을 먼저 지워 카운슬러의 접근을 바로 끊고, 그다음 멤버십을 지운다.
async function leaveClass(c) {
  if (!(await ask(t("cl_leave_q").replace("{c}", c.name), t("cl_leave")))) return;
  try {
    clMsg(t("gd_working"));
    await classCall({ op: "leave", code: c.code });
    myClasses = myClasses.filter((x) => x.code !== c.code);
    clMsg(t("cl_left").replace("{c}", c.name));
  } catch (e) { clMsg(`${t("gd_fail")}: ${e.message}`); }
  renderClass();
}
$("#clFind").addEventListener("click", async () => {
  try {
    const c = await classCall({ op: "lookup", code: $("#clCode").value });
    if (myClasses.some((x) => x.code === c.code)) return clMsg(t("cl_already"));
    clMsg("");
    askJoin(c);
  } catch (e) { clMsg(e.message); }
});
$("#coCreate").addEventListener("click", async () => {
  const name = $("#coName").value.trim();
  if (!name) return coMsg(t("cl_name_req"));
  try {
    const c = await classCall({ op: "create", name });
    $("#coName").value = "";
    coMsg(t("cl_created").replace("{c}", c.name).replace("{k}", c.code));
    await loadCounselor();
  } catch (e) { coMsg(e.message); }
});
$("#coLoad").addEventListener("click", () => loadCounselor());
async function loadCounselor() {
  try { coClasses = (await classCall({ op: "classes" })).classes; } catch (e) { coMsg(e.message); }
  renderClass();
}
// 학생 사본 읽기 (클래스 주인만). 아직 새 방식으로 저장하지 않은 학생은 'none'.
async function readStudents(c) {
  try {
    coMsg(t("gd_working"));
    for (const st of (await classCall({ op: "read", code: c.code })).students) {
      try { roster[st.email] = st.snapshot ? parseSnapshot(st.snapshot) : { error: "none" }; }
      catch (e) { roster[st.email] = { error: e.message }; }
    }
    coMsg("");
  } catch (e) { coMsg(`${t("gd_fail")}: ${e.message}`); }
  renderClass();
}
const byDeadline = (a, b) => (a.deadline || "9999").localeCompare(b.deadline || "9999");
function studentView(m) {
  const s = roster[m.email];
  const head = el("h4", { textContent: m.email });
  if (!s) return el("div", { className: "card" }, head, el("p", { className: "muted", textContent: t("cl_not_loaded") }));
  if (s.error) return el("div", { className: "card" }, head, el("p", { className: "muted", textContent: s.error === "none" ? t("cl_no_share") : `${t("gd_fail")}: ${s.error}` }));
  // 학교마다: 남은 필수(빨강) → 남은 선택 → 끝남. '필수가 남은 것만'이면 다 끝낸 학교는 숨긴다.
  const names = (list) => list.map((i) => t(`ck_${i.k}`) + (i.state === "na" ? ` (${t("cs_na")})` : "")).join(", ") || t("co_none");
  const shown = [...s.apps].sort(byDeadline).map((a) => ({ a, g: itemGroups(a.items) })).filter(({ g }) => !coView.only || g.missing.length);
  const apps = shown.map(({ a, g }) => el("div", { className: "co-app" },
    el("div", { className: "row tr-head" }, el("b", { textContent: a.school }),
      el("span", { className: "muted", textContent: [a.round, a.deadline, a.status === "prep" ? dday(a.deadline) : t(`st_${a.status}`)].filter(Boolean).join(" · ") }),
      el("span", { className: "num muted", textContent: `${a.done} / ${a.total}` }),
      a.src && el("a", { className: "mini", href: a.src, target: "_blank", rel: "noopener", textContent: `${t("tr_src")} ↗` })),
    el("div", { className: g.missing.length ? "co-miss" : "muted", textContent: `${t("co_missing")}: ${names(g.missing)}` }),
    !coView.only && el("div", { className: "muted", textContent: `${t("co_optional")}: ${names(g.optional)}` }),
    !coView.only && el("div", { className: "muted", textContent: `${t("co_done")}: ${names(g.done)}` })));
  if (coView.only && !shown.length) apps.push(el("p", { className: "muted", textContent: t("co_all_set") }));
  const essayDone = el("p", { className: "muted", textContent: `${t("co_essays")}: ${s.essays.filter((e) => e.done).length} / ${s.essays.length}` });
  const essays = s.essays.map((e) => el("details", {},
    el("summary", { textContent: [e.title || e.college || t("new_essay"), t(e.done ? "es_done" : e.text.trim() ? "es_draft" : "es_planned"), `${e.words} ${t("cl_words")}`, e.ai ? `AI ${e.ai.total}/100` : t("cl_no_ai")].join(" · ") }),
    e.prompt && el("p", { className: "muted", textContent: e.prompt }),
    e.ai && el("p", { className: "muted", textContent: e.ai.criteria.map((c) => `${CRIT_KEY[c.name] ? t(CRIT_KEY[c.name]) : c.name} ${c.score}/20`).join(" · ") }),
    el("p", { style: "white-space:pre-wrap", textContent: e.text })));
  return el("div", { className: "card" }, head, el("p", { className: "muted", textContent: `${t("cl_updated")}: ${when(s.updatedAt)}` }), ...apps, essayDone, ...essays);
}
const coView = { only: false, sort: "name" }; // 카운슬러 화면: 필수가 남은 것만 / 정렬
const SORTS = ["name", "missing", "next"];
// 반 전체 표: 학생마다 학교 수, 필수 서류 완료/전체, 다음 마감, 필수가 남은 학교 수(빨강). 불러온 학생만 계산한다.
function classOverview(members) {
  const rows = members.map((m) => ({ m, s: roster[m.email] })).filter(({ s }) => s && !s.error).map(({ m, s }) => ({ m, sum: studentSummary(s) }));
  if (!rows.length) return null;
  return el("div", {}, el("h4", { textContent: t("co_ov_h") }),
    el("div", { className: "row" },
      el("label", { className: "check" }, el("input", { type: "checkbox", checked: coView.only, onchange: (e) => { coView.only = e.target.checked; renderClass(); } }), el("span", { textContent: t("co_only_missing") })),
      el("span", { className: "muted", textContent: t("co_sort") }), select(SORTS, coView.sort, (e) => { coView.sort = e.target.value; renderClass(); }, (o) => t(`co_sort_${o}`))),
    el("div", { className: "scroll" }, el("table", {},
      el("thead", {}, el("tr", {}, ...["co_th_student", "co_th_schools", "co_th_req", "co_th_next", "co_th_missing"].map((k) => el("th", { textContent: t(k) })))),
      el("tbody", {}, ...sortMembers(rows.map((r) => r.m)).map((m) => rows.find((r) => r.m === m)).filter(({ sum }) => !coView.only || sum.missingSchools).map(({ m, sum }) => el("tr", {},
        el("td", { textContent: m.email }), el("td", { className: "num", textContent: sum.schools }),
        el("td", { className: "num", textContent: `${sum.reqDone} / ${sum.reqTotal}` }),
        el("td", { textContent: sum.next ? `${sum.next} (${dday(sum.next)})` : "–" }),
        el("td", { className: `num${sum.missingSchools ? " co-miss" : ""}`, textContent: sum.missingSchools })))))));
}
// 정렬: 이름 / 필수가 남은 학교 많은 순 / 다음 마감 빠른 순. 아직 못 불러온 학생은 맨 뒤.
function sortMembers(members) {
  const sum = (m) => (roster[m.email] && !roster[m.email].error ? studentSummary(roster[m.email]) : null);
  const key = (m) => { const x = sum(m); return coView.sort === "missing" ? -(x?.missingSchools ?? -1) : coView.sort === "next" ? x?.next || "9999" : 0; };
  return [...members].sort((a, b) => { const ka = key(a), kb = key(b); return (ka < kb ? -1 : ka > kb ? 1 : 0) || a.email.localeCompare(b.email); });
}
function renderClass() {
  const on = signedIn();
  $("#clLogin").hidden = on;
  for (const b of document.querySelectorAll("#clFind, #coCreate, #coLoad")) b.disabled = !on;
  const row = (c, btn) => el("div", { className: "row" }, el("span", { textContent: `${c.name} · ${c.counselor}` }), btn);
  $("#clInv").replaceChildren(...(on ? myInvites : []).map((c) => row(c, el("button", { className: "btn mini", textContent: t("cl_join"), onclick: () => askJoin(c) }))));
  $("#clMine").replaceChildren(...(on ? myClasses : []).map((c) => row(c, el("button", { className: "btn ghost mini", textContent: t("cl_leave"), onclick: () => leaveClass(c) }))));
  $("#coList").replaceChildren(...(on && coClasses ? coClasses : []).map((c) => {
    const emails = el("input", { placeholder: t("cl_emails_ph") });
    const invite = el("button", { className: "btn ghost mini", textContent: t("cl_invite"), onclick: async () => {
      try { await classCall({ op: "invite", code: c.code, emails: emails.value.split(/[\s,;]+/).filter(Boolean) }); coMsg(t("cl_invited")); await loadCounselor(); } catch (e) { coMsg(e.message); }
    } });
    return el("div", { className: "track" },
      el("div", { className: "row tr-head" }, el("b", { textContent: c.name }), el("span", { className: "tag", textContent: `${t("cl_code")} ${c.code}` }), el("span", { className: "muted", textContent: t("cl_n").replace("{n}", c.members.length) })),
      el("div", { className: "row" }, emails, invite),
      c.invites.length > 0 && el("p", { className: "muted", textContent: `${t("cl_pending")}: ${c.invites.join(", ")}` }),
      el("div", { className: "row" },
        c.members.length > 0 && el("button", { className: "btn mini", textContent: t("cl_read"), onclick: () => readStudents(c) })),
      classOverview(c.members),
      ...sortMembers(c.members).filter((m) => !coView.only || !roster[m.email] || roster[m.email].error || studentSummary(roster[m.email]).missingSchools).map(studentView));
  }));
}

// 로그아웃 창: 계정과 역할을 보이고, 아직 안 올라간 수정을 먼저 서버에 올린 뒤 결과를 알린다.
// 돌려주는 값 = 실패 이유 ("" 이면 문제없음)
async function flushCloud() {
  while (cloudBusy) await new Promise((r) => setTimeout(r, 200)); // 이미 올리는 중이면 끝나길 기다린다
  if (!(cloudSub && signedIn() && data.savedAt !== sync.savedAt)) return "";
  clearTimeout(cloudTimer);
  try { await cloudPush(); } catch (err) { return err.code === "conflict" ? t("cloud_conflict") : err.message; } // 더 새 서버 자료는 덮어쓰지 않는다
  return "";
}
async function askSignOut() {
  const d = $("#outAsk"), st = $("#outSave"), btns = [$("#outKeep"), $("#outErase")];
  const { email, name, picture } = jwt(idToken);
  $("#outWho").replaceChildren(...[picture && el("img", { src: picture, alt: "", referrerPolicy: "no-referrer" }),
    el("div", {}, el("strong", { textContent: name || email || "" }), el("br"),
      el("span", { className: "muted", textContent: [name && email, t(`out_as_${roleOf(data)}`)].filter(Boolean).join(" · ") }))].filter(Boolean));
  st.className = "muted";
  st.textContent = t("out_checking");
  for (const b of btns) b.disabled = true;
  d.showModal();
  const err = await flushCloud();
  const s = outSaveState({ savedAt: data.savedAt, syncedAt: sync.savedAt, err });
  st.className = s === "saved" ? "muted" : "note";
  st.textContent = t(`out_${s}`).replace("{e}", err);
  for (const b of btns) b.disabled = false;
}
$("#outKeep").addEventListener("click", () => signOut(false));
$("#outErase").addEventListener("click", () => signOut(true));
$("#outCancel").addEventListener("click", () => $("#outAsk").close());
$("#outBtn").addEventListener("click", askSignOut);
// erase=true 일 때만 이 기기의 자료를 지운다. 서버 자료는 그대로 둔다 (다시 로그인하면 불러온다).
function signOut(erase) {
  $("#outAsk").close();
  clearTimeout(cloudTimer);
  idToken = null;
  cloudSub = "";
  myClasses = [];
  renderClass();
  aiLeft = null;
  needClick = false;
  try { localStorage.removeItem(GSI_KEY); } catch {}
  try { google.accounts.id.disableAutoSelect(); } catch {}
  if (erase) {
    try { for (const k of [KEY, SYNC_KEY, THEME_KEY]) localStorage.removeItem(k); } catch {}
    return location.reload();
  }
  cloudMsg(t("signed_out"));
  headLogin();
  sendState();
  goHome(); // 학생/카운슬러 로그인 버튼이 있는 시작 페이지로
}


$("#wipeBtn").addEventListener("click", async () => {
  if (!(await ask(t("wipe_q"), t("wipe")))) return;
  try { localStorage.removeItem(KEY); } catch {}
  location.reload();
});

function renderAll() {
  fillProfile();
  renderActivities();
  renderHonors();
  renderEssays();
  renderApps();
  renderSidebarMeta();
  if (lastOrder) showOrder(lastOrder.box, lastOrder.out, lastOrder.actIds, lastOrder.honIds);
  showTab(tab);
}
// Subtle entry motion without tilting the working surface.
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const io = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add("in"); io.unobserve(entry.target); }
  }, { threshold: 0.1 });
  document.querySelectorAll("#landing .preview .frame, #landing .band > h2, .tile").forEach(node => { node.classList.add("reveal"); io.observe(node); });
}

const headEl = $("header");
if (headEl && typeof ResizeObserver === "function") {
  new ResizeObserver(() => document.documentElement.style.setProperty("--head-h", `${headEl.offsetHeight}px`)).observe(headEl);
}

applyLang();
if (signedUp(data) && wasIn()) gsiReady().catch(() => {}); // 돌아온 사람: 자동 로그인하면 고르지 않고 저장된 역할로 '내 노트 열기'
setView(true); // 가입한 사람도 항상 시작 페이지에서 연다. '내 노트 열기'로 들어간다.
