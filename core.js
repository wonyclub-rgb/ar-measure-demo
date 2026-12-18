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

  // 사진 모드: 픽셀 점 [x,y]. 기준(ref1-ref2)이 refCm 이면 cm/px 로 환산(동물과 같은 거리·평면 가정)
  function photoCalc(P, refCm, imgW, imgH) {
    const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const r = { warn: [] };
    const refPx = P.ref1 && P.ref2 ? d2(P.ref1, P.ref2) : null;
    const s = refPx && refCm > 0 ? refCm / 100 / refPx : null;      // m/px
    const hPx = P.ground && P.top ? d2(P.ground, P.top) : null;
    const lPx = P.front && P.rear ? d2(P.front, P.rear) : null;
    r.scale_m_per_px = s;
    if (s && hPx) r.height_m = hPx * s;
    if (s && lPx) r.length_m = lPx * s;
    if (hPx && lPx) r.ratio = lPx / hPx;
    if (refPx != null && imgW && refPx < 0.05 * imgW) r.warn.push('기준 길이가 사진에서 너무 짧습니다(오차 큼)');
    if (refPx != null && P.ground && imgH) {
      const my = (P.ref1[1] + P.ref2[1]) / 2;
      if (Math.abs(my - P.ground[1]) > 0.15 * imgH) r.warn.push('기준이 동물 발 위치와 높이 차이가 큽니다 → 다른 거리일 수 있음');
    }
    return r;
  }

  // ---------- 고정 폰 자동 계측 (live.html)
  // 휴대폰 좌표: x 오른쪽, y 위, z 화면 밖. 후면 카메라 광축 = -z.
  // upDev = 중력 반대 방향(가속도계 accelerationIncludingGravity, 정지 시)
  // angle = 화면 회전(screen.orientation.angle). 영상 프레임은 화면 방향과 같다고 가정
  function camBasis(upDev, angle) {
    const t = angle * Math.PI / 180;
    const right = [Math.cos(t), -Math.sin(t), 0], down = [-Math.sin(t), -Math.cos(t), 0], fwd = [0, 0, -1];
    let Y = unit(upDev);
    if (dot(Y, mul(down, -1)) < 0) Y = mul(Y, -1);       // 기기별 부호 차이 보정(화면 위쪽이 하늘 쪽)
    let fh = sub(fwd, mul(Y, dot(fwd, Y)));
    if (len(fh) < 1e-3) return null;                     // 카메라가 바로 위·아래를 봄
    fh = unit(fh);
    const Z = mul(fh, -1), X = cross(Y, Z);
    const w = v => [dot(v, X), dot(v, Y), dot(v, Z)];
    const F = w(fwd);
    return { right: w(right), down: w(down), fwd: F, pitch_deg: Math.asin(Math.max(-1, Math.min(1, F[1]))) * 180 / Math.PI };
  }
  function focalFromFov(W, H, fovLongDeg) { return Math.max(W, H) / 2 / Math.tan(fovLongDeg * Math.PI / 360); }
  function pixelRay(cam, u, v) {
    const x = (u - cam.W / 2) / cam.f, y = (v - cam.H / 2) / cam.f;
    return unit(add(add(mul(cam.basis.right, x), mul(cam.basis.down, y)), cam.basis.fwd));
  }
  // box {x0,y0,x1,y1} 픽셀. 카메라 = 원점, 바닥 y = -camH
  function boxMeasure(cam, box, camH) {
    const o = [0, 0, 0], floorY = -camH, cx = (box.x0 + box.x1) / 2, vm = (box.y0 + box.y1) / 2;
    const g = groundPoint(o, pixelRay(cam, cx, box.y1), floorY);
    if (!g) return null;
    const pl = facingPlane(g, o);
    if (!pl) return null;
    const top = onPlane(o, pixelRay(cam, cx, box.y0), pl);
    const L = onPlane(o, pixelRay(cam, box.x0, vm), pl), R = onPlane(o, pixelRay(cam, box.x1, vm), pl);
    return { ground: g, height_m: top ? top[1] - floorY : null, length_m: L && R ? len(sub(L, R)) : null, dist_m: Math.hypot(g[0], g[2]) };
  }
  // 기울기 보정: 세계 X(수평·좌우) 축으로 deg 만큼 회전 → 광축이 위로 deg
  function pitchRotate(basis, deg) {
    if (!deg) return basis;
    const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    const R = v => [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
    const F = R(basis.fwd);
    return { right: R(basis.right), down: R(basis.down), fwd: F, pitch_deg: Math.asin(Math.max(-1, Math.min(1, F[1]))) * 180 / Math.PI };
  }
  // 키(높이)를 아는 대상의 상자들로 기울기 오차(도)를 찾음. 높이는 기울기에 대해 단조 감소
  function calibratePitch(cam, boxes, camH, trueH) {
    const hAt = d => median(boxes.map(b => { const m = boxMeasure({ ...cam, basis: pitchRotate(cam.basis, d) }, b, camH); return m ? m.height_m : NaN; }));
    let lo = -8, hi = 8, hl = hAt(lo), hh = hAt(hi);
    if (hl == null || hh == null || (hl - trueH) * (hh - trueH) > 0) return null;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, hm = hAt(m); if (hm == null) return null; if ((hm - trueH) * (hl - trueH) > 0) { lo = m; hl = hm; } else hi = m; }
    return (lo + hi) / 2;
  }
  const median = a => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? (b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2) : null; };
  // 한 번 지나감(samples: {t, ground, height_m, length_m, edge}) 요약
  function passSummary(S) {
    const ok = S.filter(s => !s.edge && s.height_m != null);
    const r = { n: S.length, n_full: ok.length, height_m: median(ok.map(s => s.height_m)), length_m: median(ok.map(s => s.length_m)),
      dist_m: median(S.map(s => Math.hypot(s.ground[0], s.ground[2]))), duration_s: S.length ? S[S.length - 1].t - S[0].t : 0 };
    const V = ok.length >= 4 ? ok : S;                    // 속도는 화면 가장자리에 잘린 프레임 빼고
    if (V.length >= 4 && V[V.length - 1].t - V[0].t > 0.3) {
      const fit = k => { const n = V.length, mt = V.reduce((a, s) => a + s.t, 0) / n, mx = V.reduce((a, s) => a + s.ground[k], 0) / n;
        let num = 0, den = 0; for (const s of V) { num += (s.t - mt) * (s.ground[k] - mx); den += (s.t - mt) ** 2; } return den ? num / den : 0; };
      const vx = fit(0), vz = fit(2); r.speed_mps = Math.hypot(vx, vz); r.dir = vx >= 0 ? '→' : '←';
    }
    return r;
  }

  const API = { pitchRotate, calibratePitch, camBasis, focalFromFov, pixelRay, boxMeasure, passSummary, median, photoCalc, sub, add, mul, dot, cross, len, unit, rayPlane, groundPoint, facingPlane, bodyPlane,
    onPlane, personHeight, animalMeasures, grazeDeg };
  g.ARM = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
