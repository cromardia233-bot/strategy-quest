// 사용법: node tools/validate.js content/m2.js [content/m3.js ...]
// 콘텐츠 파일의 스키마와 품질 규칙을 검사합니다.
const fs = require("fs");
const vm = require("vm");

const SRC = fs.readFileSync(__dirname + "/../content/helpers.js", "utf8");
const TYPES = ["concept", "drill", "case", "interview", "apply", "boss"];
const PATTERN = ["concept", "drill", "case", ["concept", "drill"], "interview", "apply"];
const TAG_OK = /<(?!\/?b>)[^>]*>/; // <b>, </b> 외의 태그 찾기

let failed = 0;
for (const file of process.argv.slice(2)) {
  const errs = [];
  const err = (where, msg) => errs.push(`${where}: ${msg}`);
  const ctx = { MONTHS: [] };
  vm.createContext(ctx);
  try {
    vm.runInContext(SRC, ctx);
    vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
  } catch (e) {
    console.log(`✗ ${file}\n  문법/실행 오류: ${e.message}`);
    failed++;
    continue;
  }
  const months = ctx.MONTHS;
  if (months.length !== 1) err(file, `addMonth 호출이 ${months.length}번입니다 (1번이어야 함)`);
  const M = months[0] || { weeks: [] };
  const isM1 = M.n === 1;
  for (const k of ["n", "title", "sub", "goal"]) if (!M[k]) err("month", `${k} 없음`);
  if (!isM1 && M.weeks.length !== 4) err("month", `주가 ${M.weeks.length}개 (4개여야 함)`);
  let nCase = 0, nInt = 0, nNum = 0;
  M.weeks.forEach((W, wi) => {
    if (!W.title || !W.sub) err(`W${wi + 1}`, "title/sub 없음");
    if (!isM1 && W.days.length !== 6) err(`W${wi + 1}`, `세션 ${W.days.length}개 (6개여야 함)`);
    W.days.forEach((D, di) => {
      const at = `W${wi + 1}-S${di + 1} ‘${D.t}’`;
      if (!TYPES.includes(D.type)) err(at, `type 오류: ${D.type}`);
      if (!isM1) {
        let want = PATTERN[di];
        if (wi === 3 && di === 5) want = "boss";
        if (Array.isArray(want) ? !want.includes(D.type) : D.type !== want) err(at, `이 자리는 type ${want}이어야 함 (현재 ${D.type})`);
      }
      for (const k of ["t", "c", "m"]) if (!D[k] || typeof D[k] !== "string") err(at, `${k} 없음`);
      if (!Array.isArray(D.q) || !D.q.length) err(at, "q 없음");
      if (["case", "interview", "boss"].includes(D.type) && !D.sc) err(at, "sc(상황) 필요");
      if (D.type === "case" && !D.reveal) err(at, "reveal(실제로 일어난 일) 필요");
      if (!isM1 && ["interview", "boss"].includes(D.type) && !D.model) err(at, "model(모범 답안) 필요");
      if ((D.type === "boss") !== !!D.boss) err(at, "boss:true는 type boss에만, 그리고 반드시");
      const qRange = { concept: [2, 3], drill: [3, 4], case: [2, 3], interview: [3, 5], apply: [1, 2], boss: [3, 5] }[D.type];
      if (!isM1 && qRange && (D.q.length < qRange[0] || D.q.length > qRange[1])) err(at, `질문 ${D.q.length}개 (${qRange.join("~")}개여야 함)`);
      for (const k of ["c", "sc", "reveal"]) if (D[k] && TAG_OK.test(D[k])) err(at, `${k}에 <b> 외 태그 사용`);
      for (const k of ["t", "m", "model"]) if (D[k] && /<[^>]+>/.test(D[k])) err(at, `${k}에는 태그 금지`);
      (D.q || []).forEach((q, qi) => {
        const qa = `${at} Q${qi + 1}`;
        if (!q.q) err(qa, "질문 문장 없음");
        if (/<[^>]+>/.test(q.q)) err(qa, "질문에 태그 금지");
        if (q.num) {
          nNum++;
          if (!(typeof q.a === "number" && isFinite(q.a) && q.a > 0)) err(qa, `정답은 양수여야 함: ${q.a}`);
          if (!["exact", "fermi"].includes(q.mode)) err(qa, `mode는 exact/fermi: ${q.mode}`);
          if (typeof q.unit !== "string") err(qa, "unit 문자열 필요 (단위 없으면 \"\")");
          if (!q.w || q.w.length < 20) err(qa, "풀이(why)가 너무 짧음");
        } else {
          if (!Array.isArray(q.o) || q.o.length !== 3) { err(qa, "선택지는 정확히 3개"); return; }
          const sc = q.o.map(o => o.s).sort().join("");
          if (!isM1 && sc !== "012") err(qa, `점수는 2·1·0 각 1개씩이어야 함 (현재 ${sc})`);
          q.o.forEach((o, oi) => {
            if (!o.t || !o.w) err(qa, `선택지 ${oi + 1}의 text/why 없음`);
            if (/<[^>]+>/.test(o.t + o.w)) err(qa, "선택지에 태그 금지");
          });
          const best = q.o.find(o => o.s === 2), lens = q.o.map(o => o.t.length);
          if (best && best.t.length === Math.max(...lens) && Math.max(...lens) > 1.8 * Math.min(...lens)) q._longBest = true;
        }
      });
      if (D.type === "case") nCase++;
      if (D.type === "interview") nInt++;
    });
  });
  // 정답이 항상 가장 긴 선택지면 길이만 보고 맞힐 수 있으므로 경고
  const all = M.weeks.flatMap(W => W.days.flatMap(D => D.q.filter(q => !q.num)));
  const longBest = all.filter(q => q._longBest).length;
  const warn = all.length && longBest / all.length > 0.5 ? `\n  ⚠ 경고: 객관식 ${all.length}개 중 ${longBest}개에서 정답이 눈에 띄게 가장 긴 선택지입니다. 오답도 구체적으로 써서 길이로 맞히지 못하게 하세요.` : "";
  if (errs.length) {
    failed++;
    console.log(`✗ ${file} — 오류 ${errs.length}개\n  ` + errs.join("\n  ") + warn);
  } else {
    const nDays = M.weeks.reduce((a, W) => a + W.days.length, 0);
    console.log(`✓ ${file} — ${M.n}단계 ‘${M.title}’: ${nDays}세션, 케이스 ${nCase}, 인터뷰 ${nInt}, 숫자 문제 ${nNum}` + warn);
  }
}
process.exit(failed ? 1 : 0);
