// AR 계측 계산부 (화면·WebXR 과 분리, Node 로 시험 가능)
// 좌표: WebXR local 공간, 단위 m, +y = 위(중력 반대)
(function (g) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => mul(a, 1 / len(a));
  const UP = [0, 1, 0];

  // 광선과 평면(점 p0, 법선 n) 교점. 평행하거나 뒤쪽이면 null
  function rayPlane(o, d, p0, n) {
    const den = dot(d, n);
    if (Math.abs(den) < 1e-6) return null;
    const s = dot(sub(p0, o), n) / den;
    return s > 0 ? add(o, mul(d, s)) : null;
  }

  // 바닥점: 화면 가운데 광선과 바닥 높이 y=floorY 평면 교점
  function groundPoint(o, d, floorY) {
    return rayPlane(o, d, [0, floorY, 0], UP);
  }

  // 사람: 발 바닥점을 지나고 카메라를 향한 수직 평면
  function facingPlane(foot, camPos) {
    const h = sub(camPos, foot); h[1] = 0;
    if (len(h) < 1e-6) return null;
    return { p0: foot, n: unit(h) };
  }

  // 동물: 앞·뒤 바닥점 두 개를 지나는 수직 평면, 카메라 반대쪽으로 offset(m) 만큼 이동(몸 중심선)
  function bodyPlane(g1, g2, camPos, offset) {
    const along = sub(g2, g1); along[1] = 0;
    if (len(along) < 0.05) return null;
    let n = unit(cross(along, UP));
    if (dot(sub(camPos, g1), n) < 0) n = mul(n, -1);      // n = 카메라 쪽
    return { p0: sub(g1, mul(n, offset || 0)), n };
  }

  function onPlane(o, d, pl) { return pl ? rayPlane(o, d, pl.p0, pl.n) : null; }

  function personHeight(floorY, foot, head) {
    return head ? head[1] - floorY : null;
  }

  function animalMeasures(floorY, P) {
    const r = {};
    if (P.withers) r.height_m = P.withers[1] - floorY;
    if (P.shoulder && P.pin) r.length_m = len(sub(P.shoulder, P.pin));
    if (P.hoofF && P.hoofR) { const a = sub(P.hoofF, P.hoofR); a[1] = 0; r.hoof_gap_m = len(a); }
    if (P.camPos && P.hoofF) { const a = sub(P.camPos, P.hoofF); a[1] = 0; r.distance_m = len(a); }
    return r;
  }

  // 평면과 광선이 이루는 각(도). 작으면(비스듬히 보면) 오차가 커짐
  function grazeDeg(d, pl) {
    if (!pl) return null;
    return 90 - Math.acos(Math.min(1, Math.abs(dot(unit(d), pl.n)))) * 180 / Math.PI;
  }

  const API = { sub, add, mul, dot, cross, len, unit, rayPlane, groundPoint, facingPlane, bodyPlane,
    onPlane, personHeight, animalMeasures, grazeDeg };
  g.ARM = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
