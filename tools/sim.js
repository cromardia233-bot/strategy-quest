// 사용법: node tools/sim.js
// index.html의 게임 로직을 DOM 없이 실행해 전체 과정을 하루씩 플레이해 봅니다.
const fs = require("fs");
const vm = require("vm");
const root = __dirname + "/..";
const html = fs.readFileSync(root + "/index.html", "utf8");

let out = "";
const store = {};
const el = { set innerHTML(v) { out = v; }, get innerHTML() { return out; }, textContent: "", disabled: false };
let offset = 0;
const RealDate = Date;
class FakeDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + offset * 864e5); }
  static now() { return RealDate.now() + offset * 864e5; }
}
const ctx = {
  window: { scrollTo() {} },
  document: { getElementById: () => el, addEventListener() {}, createElement: () => ({ click() {} }) },
  localStorage: { getItem: k => store[k] || null, setItem: (k, v) => (store[k] = v) },
  confirm: () => true, alert: m => { throw new Error("alert: " + m); },
  URL: { createObjectURL: () => "", revokeObjectURL() {} }, Blob: class {}, setTimeout,
  Date: FakeDate, Math, JSON, Object, Array, String, Number, Set, isFinite, parseFloat, console,
};
vm.createContext(ctx);

// <script src>를 순서대로 로드 (없는 파일은 건너뜀 — 브라우저와 동일)
const srcs = [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);
const loaded = [];
for (const s of srcs) {
  const p = root + "/" + s;
  if (!fs.existsSync(p)) continue;
  vm.runInContext(fs.readFileSync(p, "utf8"), ctx, { filename: s });
  loaded.push(s);
}
const inline = html.match(/<script>([\s\S]*?)<\/script>/)[1];
vm.runInContext(inline + "\n;this.__={DAYS,MONTHS,TOTAL,S:()=>S,view:()=>view,actions,status,totalXP,level,earned,brier,stepsOf,scoreQ};", ctx, { filename: "index.html" });
const A = ctx.__;
console.log("로드:", loaded.join(", "));
console.log("단계:", A.MONTHS.map(M => `${M.n}(${M.from}-${M.to})`).join(" "), "총", A.TOTAL, "일");

const fail = m => { console.error("✗", m); process.exit(1); };
for (let n = 1; n <= A.TOTAL; n++) {
  if (A.status(n) !== "open") fail(`Day ${n} 상태 ${A.status(n)}`);
  A.actions.start(String(n));
  const D = A.DAYS[n - 1], v = A.view(), steps = A.stepsOf(D);
  if (!out.includes(D.t.slice(0, 5))) fail(`Day ${n} 인트로 렌더`);
  A.actions.next();
  D.q.forEach((q, qi) => {
    const target = n % 3 === 0 ? 1 : 2; // 일부 날은 일부러 차선을 고름
    if (q.num) {
      v.drafts[qi] = String(target === 2 ? q.a : q.a * (q.mode === "fermi" ? 3 : 1.05));
      A.actions.submitNum(String(qi));
    } else {
      A.actions.pick(`${qi}:${q.o.findIndex(o => o.s === target)}`);
    }
    if (A.scoreQ(q, v.answers[qi]) !== target) fail(`Day ${n} Q${qi + 1} 채점 ${A.scoreQ(q, v.answers[qi])} != ${target}`);
    A.actions.next();
  });
  if (D.reveal) { if (!out.includes("실제로 일어난 일")) fail(`Day ${n} reveal 렌더`); A.actions.next(); }
  if (v.step !== steps.length - 1 || !out.includes("finishBtn")) fail(`Day ${n} 미션 단계 도달 실패`);
  v.mission = "오늘의 미션 답변입니다. 결론부터 씁니다. 근거는 세 가지입니다.";
  if (D.predict) { v.preds[0].text = "예측 테스트 " + n; v.preds[0].prob = 70; }
  if (D.review) A.S().predictions.forEach((p, i) => { if (p.outcome == null) A.actions.rev(`${p.id}:${i % 2}`); });
  A.actions.finish();
  if (A.view().tab !== "result") fail(`Day ${n} 결과 화면 없음`);
  if (D.model) { if (!out.includes("모범 답안")) fail(`Day ${n} 모범 답안 없음`); A.actions.selfRate("1"); }
  if (n === 1 && A.status(2) !== "tomorrow") fail("하루 1세션 잠금 실패");
  offset++;
}
const S = A.S();
console.log("XP", A.totalXP(), "직급", A.level(A.totalXP()).name, "· 최대 연속", S.maxStreak);
console.log("예측", S.predictions.length, "개, 복기", S.predictions.filter(p => p.outcome != null).length, "개, 브라이어", A.brier() && A.brier().score.toFixed(3));
console.log("배지", [...A.earned()].join(","));
for (const t of ["home", "map", "journal", "profile"]) { A.actions.tab(t); if (!out.includes("STRATEGY")) fail("탭 렌더 " + t); }
for (const M of A.MONTHS) { A.actions.month(String(M.n)); if (!out.includes(M.title)) fail("맵 " + M.n); }
for (let n = 1; n <= A.TOTAL; n++) { A.actions.review(String(n)); if (!out.includes(`Day ${n}.`)) fail("복습 " + n); }
console.log("✓ 전체 플레이 및 렌더 통과");
