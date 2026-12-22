/* 콘텐츠 작성용 헬퍼. 월별 콘텐츠 파일(m1.js~m6.js)보다 먼저 로드됩니다. */
// 객관식: Q("질문", ["선택지", 점수(2|1|0), "해설"], ...)
function Q(q,...o){return {q,o:o.map(([t,s,w])=>({t,s,w}))}}
// 숫자 입력: N("질문", 정답(양수), "단위", "풀이", "exact"|"fermi")
// exact: 오차 2% 이내 만점, 10% 이내 부분 점수 / fermi: 2배 이내 만점, 4배 이내 부분 점수
function N(q,a,unit,w,mode){return {num:true,q,a,unit,w,mode:mode||"exact"}}
var MONTHS=MONTHS||[];
function addMonth(m){MONTHS.push(m)}
