// 고정 폰 자동 계측 계산 시험: 알고 있는 장면을 투영해 상자를 만들고 다시 계산
const A = require('./core.js');
let fails = 0;
const check = (n, g, w, tol) => { const ok = g != null && Math.abs(g - w) <= tol; if (!ok) fails++; console.log(`${ok ? 'OK ' : 'NG '} ${n}: ${g == null ? 'null' : g.toFixed(3)} (정답 ${w}, 차 ${g == null ? '-' : ((g - w) * 100).toFixed(1)} cm)`); };
// 장면 → 픽셀(정답 생성용): 카메라 기저의 역변환
function project(cam, P) {          // P: 세계 좌표(카메라 원점)
  const b = cam.basis, x = A.dot(P, b.right), y = A.dot(P, b.down), z = A.dot(P, b.fwd);
  return [x / z * cam.f + cam.W / 2, y / z * cam.f + cam.H / 2];
}
function boxOf(cam, obj) {          // 세로로 선 상자(가로 길이 w, 깊이 d, 높이 h)를 카메라가 보는 사각형
  const pts = []; for (const dx of [-obj.w / 2, obj.w / 2]) for (const dz of [-obj.d / 2, obj.d / 2]) for (const y of [0, obj.h])
    pts.push(project(cam, [obj.x + dx, -obj.camH + y, obj.z + dz]));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
for (const [angle, W, H, upDev, name] of [[0, 720, 1280, [0, 9.7, -1.0], '세로·살짝 위로'], [90, 1280, 720, [9.7, 0, 1.4], '가로(90°)·아래로'], [0, 720, 1280, [0, -9.7, 1.0], '세로·부호 반대 기기']]) {
  const basis = A.camBasis(upDev, angle); const cam = { W, H, f: A.focalFromFov(W, H, 63), basis };
  console.log(`-- ${name}: 기울기 ${basis.pitch_deg.toFixed(1)}°`);
  // 얇은 판(깊이 0)인 사람 키 1.70 m, 3 m 앞
  const camH = 1.0, person = { x: 0.3, z: -3.0, w: 0.45, d: 0.0, h: 1.70, camH };
  const m = A.boxMeasure(cam, boxOf(cam, person), camH);
  check('키', m.height_m, 1.70, 0.005); check('폭(정면 평면 가정, 허용 2.5cm)', m.length_m, 0.45, 0.025); check('거리', m.dist_m, Math.hypot(0.3, 3), 0.01);
}
// 두께가 있는 염소(길이 1.0, 폭 0.35, 체고 0.75 ~ 머리까지) 옆모습 → 상자 하단이 가까운 쪽 발 → 높이 과소 정도 기록
{ const basis = A.camBasis([9.7, 0, 0.9], 90), cam = { W: 1280, H: 720, f: A.focalFromFov(1280, 720, 63), basis };
  const g = { x: 0, z: -2.5, w: 1.0, d: 0.35, h: 0.75, camH: 0.8 };
  const m = A.boxMeasure(cam, boxOf(cam, g), 0.8);
  console.log(`참고 두께 35cm 염소 옆모습: 높이 ${(m.height_m * 100).toFixed(1)} cm (정답 75), 길이 ${(m.length_m * 100).toFixed(1)} cm (정답 100) ← 가까운 면 기준이라 생기는 차이`); }
// 지나감 요약: 1.2 m/s 로 좌→우
{ const basis = A.camBasis([9.7, 0, 0.5], 90), cam = { W: 1280, H: 720, f: A.focalFromFov(1280, 720, 63), basis }, S = [];
  for (let i = 0; i < 30; i++) { const t = i / 10, o = { x: -1.5 + 1.2 * t, z: -3, w: 0.45, d: 0, h: 1.7, camH: 1.0 };
    const b = boxOf(cam, o); const m = A.boxMeasure(cam, b, 1.0); S.push({ t, ...m, edge: b.x0 < 2 || b.x1 > cam.W - 2 }); }
  const r = A.passSummary(S); check('지나감 속도(허용 3cm/s)', r.speed_mps, 1.2, 0.03); check('지나감 키', r.height_m, 1.7, 0.01); console.log(`   방향 ${r.dir}, 전체 ${r.n} 프레임 중 화면 안 ${r.n_full}`); }
console.log(A.camBasis([0, 0, 9.8], 0) === null ? 'OK  폰을 눕혀 바닥만 보면 계산 안 함' : (fails++, 'NG 눕힘'));
// 기울기 센서 2° 틀림 → 3 m 에서 키 아는 사람으로 보정 → 2 m·4.5 m 에서도 맞는지
{ const real = A.camBasis([9.8 * Math.cos(-0.05), 0, 9.8 * Math.sin(0.05)], 90), W = 1280, H = 720, f = A.focalFromFov(W, H, 63);
  const camR = { W, H, f, basis: real }, camS = { W, H, f, basis: A.pitchRotate(real, 2) };   // 센서가 2° 틀린 값
  const mk = z => boxOf(camR, { x: 0, z, w: 0.45, d: 0, h: 1.70, camH: 1.0 });
  console.log(`보정 전 3 m: ${(A.boxMeasure(camS, mk(-3), 1.0).height_m * 100).toFixed(1)} cm`);
  const d = A.calibratePitch(camS, [mk(-3), mk(-3.05)], 1.0, 1.70);
  check('찾은 기울기 오차(°)', d, -2, 0.01);
  const camC = { ...camS, basis: A.pitchRotate(camS.basis, d) };
  for (const z of [-2, -4.5]) check(`보정 후 ${-z} m 키`, A.boxMeasure(camC, mk(z), 1.0).height_m, 1.70, 0.003); }
process.exit(fails ? 1 : 0);
