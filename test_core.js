const A = require('./core.js');
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
function aim(cam, target, noiseDeg) {        // 화면 가운데를 목표에 맞춘 광선(손떨림 각도 잡음)
  let d = A.unit(A.sub(target, cam));
  const e = noiseDeg * Math.PI / 180;
  const p1 = A.unit(A.cross(d, [0, 1, 0])), p2 = A.cross(p1, d);
  return A.unit(A.add(d, A.add(A.mul(p1, gauss() * e), A.mul(p2, gauss() * e))));
}
const floorY = -1.30; let fails = 0;
function check(name, got, want, tol) {
  const ok = Math.abs(got - want) <= tol; if (!ok) fails++;
  console.log(`${ok ? 'OK ' : 'NG '} ${name}: ${got.toFixed(4)} (정답 ${want.toFixed(4)}, 차 ${((got - want) * 1000).toFixed(1)} mm)`);
}
// 1) 사람 키 1.72 m, 2.5 m 앞, 잡음 없음
{ const cam = [0.1, 0, 0], foot = [0.3, floorY, -2.5], head = [0.3, floorY + 1.72, -2.5];
  const f = A.groundPoint(cam, aim(cam, foot, 0), floorY);
  const pl = A.facingPlane(f, cam), h = A.onPlane(cam, aim(cam, head, 0), pl);
  check('사람 키(잡음 0)', A.personHeight(floorY, f, h), 1.72, 1e-6); }
// 2) 염소: 카메라 쪽 발굽은 정중면보다 0.09 m 가까움, 기갑 0.68, 체장 0.733
const goat = (cam, off, noise) => {
  const mid = -2.4, near = mid + 0.09;          // z: 카메라에서 멀수록 음수
  const T = { hoofF: [0.30, floorY, near], hoofR: [-0.30, floorY, near],
    withers: [0.18, floorY + 0.68, mid], shoulder: [0.38, floorY + 0.52, mid], pin: [-0.353, floorY + 0.60, mid] };
  const gF = A.groundPoint(cam, aim(cam, T.hoofF, noise), floorY), gR = A.groundPoint(cam, aim(cam, T.hoofR, noise), floorY);
  const pl = A.bodyPlane(gF, gR, cam, off);
  const P = { hoofF: gF, hoofR: gR, camPos: cam };
  for (const k of ['withers', 'shoulder', 'pin']) P[k] = A.onPlane(cam, aim(cam, T[k], noise), pl);
  return A.animalMeasures(floorY, P);
};
const trueLen = Math.hypot(0.38 + 0.353, 0.52 - 0.60);
{ const r = goat([0, 0, 0], 0.09, 0); check('염소 체고(보정 9cm, 잡음 0)', r.height_m, 0.68, 1e-6); check('염소 체장(보정 9cm, 잡음 0)', r.length_m, trueLen, 1e-6); }
{ const r = goat([0, 0, 0], 0, 0); console.log(`참고 보정 0cm 이면 체고 차 ${((r.height_m-0.68)*1000).toFixed(1)} mm, 체장 차 ${((r.length_m-trueLen)*1000).toFixed(1)} mm`); }
// 3) 손떨림 0.3° 반복 200회 → 오차 분포
for (const nd of [0.3, 0.6]) {
  const eh = [], el = [];
  for (let i = 0; i < 200; i++) { const r = goat([0.05 * gauss(), 0, 0], 0.09, nd); eh.push(r.height_m - 0.68); el.push(r.length_m - trueLen); }
  const rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length) * 1000;
  console.log(`조준 흔들림 ${nd}° → 체고 RMS ${rms(eh).toFixed(1)} mm, 체장 RMS ${rms(el).toFixed(1)} mm`);
}
// 4) 이상 입력
console.log(A.bodyPlane([0, floorY, -2], [0.01, floorY, -2], [0, 0, 0], 0) === null ? 'OK  발굽 너무 가까움 → 평면 없음' : (fails++, 'NG'));
console.log(A.groundPoint([0, 0, 0], [0, 1, 0], floorY) === null ? 'OK  위를 보면 바닥점 없음' : (fails++, 'NG'));
process.exit(fails ? 1 : 0);
