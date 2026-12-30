/**
 * Efek AR wajah berbasis Face Landmarker MediaPipe.
 *
 * Modul ini murni menggambar (tanpa model/React) supaya bisa dipakai di
 * pratinjau (overlay canvas) maupun saat capture/ekspor. Semua bentuk
 * diturunkan dari landmark wajah sehingga ikut bergerak, miring, dan
 * berskala mengikuti jarak wajah ke kamera.
 */

export const FACE_AR_EFFECTS = [
  {
    value: "none",
    label: "Tanpa AR",
    swatch: "linear-gradient(135deg, #FEF3E2 0%, #E8B9A5 55%, #BF3131 100%)",
  },
  {
    value: "glasses",
    label: "Kacamata",
    swatch: "linear-gradient(135deg, #2B1B22 0%, #6E4A52 55%, #C7A16B 100%)",
  },
  {
    value: "cat",
    label: "Kucing",
    swatch: "linear-gradient(135deg, #4A2A21 0%, #C07A4B 55%, #F4A7B9 100%)",
  },
  {
    value: "bunny",
    label: "Kelinci",
    swatch: "linear-gradient(135deg, #FFF7F0 0%, #F7C6D6 55%, #E7A6BC 100%)",
  },
  {
    value: "makeup",
    label: "Rias",
    swatch: "linear-gradient(135deg, #FFD9E4 0%, #E8739C 55%, #A8325A 100%)",
  },
  {
    value: "crown",
    label: "Mahkota",
    swatch: "linear-gradient(135deg, #FFF0A8 0%, #E6A92E 55%, #9A6412 100%)",
  },
] as const;

export type FaceArEffectValue = (typeof FACE_AR_EFFECTS)[number]["value"];

export function faceArLabel(value: FaceArEffectValue): string {
  return (
    FACE_AR_EFFECTS.find((effect) => effect.value === value)?.label ??
    FACE_AR_EFFECTS[0].label
  );
}

export type FaceLandmark = {
  x: number;
  y: number;
};

export type FacePoint = {
  x: number;
  y: number;
};

export type FacePointMapper = (x: number, y: number) => FacePoint;

export type FaceProjection = {
  /** Ukuran kanvas target dalam piksel. */
  width: number;
  height: number;
  /** Cermin horizontal (pratinjau self-view / capture dengan mirror aktif). */
  mirror: boolean;
  /** Area video (0–1) yang tampil setelah crop center/cover. */
  cropX: number;
  cropY: number;
  cropWidth: number;
  cropHeight: number;
};

export const FACE_LANDMARK_COUNT = 468;

/** Hitung area crop center (cover) dari rasio video ke rasio target. */
export function getFaceCropBounds(
  videoAspect: number,
  boxAspect: number,
): { cropX: number; cropY: number; cropWidth: number; cropHeight: number } {
  const safeVideo = videoAspect > 0 ? videoAspect : 4 / 3;
  const safeBox = boxAspect > 0 ? boxAspect : 4 / 3;
  if (safeVideo > safeBox) {
    const cropWidth = safeBox / safeVideo;
    return {
      cropX: (1 - cropWidth) / 2,
      cropY: 0,
      cropWidth,
      cropHeight: 1,
    };
  }
  if (safeVideo < safeBox) {
    const cropHeight = safeVideo / safeBox;
    return {
      cropX: 0,
      cropY: (1 - cropHeight) / 2,
      cropWidth: 1,
      cropHeight,
    };
  }
  return { cropX: 0, cropY: 0, cropWidth: 1, cropHeight: 1 };
}

export function createFacePointMapper(
  projection: FaceProjection,
): FacePointMapper {
  const { width, height, mirror, cropX, cropY, cropWidth, cropHeight } =
    projection;
  return (x: number, y: number) => {
    const mappedX = ((x - cropX) / cropWidth) * width;
    const mappedY = ((y - cropY) / cropHeight) * height;
    return {
      x: mirror ? width - mappedX : mappedX,
      y: mappedY,
    };
  };
}

function distance(a: FacePoint, b: FacePoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function midpoint(a: FacePoint, b: FacePoint): FacePoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function centroid(points: FacePoint[]): FacePoint {
  let x = 0;
  let y = 0;
  for (const point of points) {
    x += point.x;
    y += point.y;
  }
  return { x: x / Math.max(points.length, 1), y: y / Math.max(points.length, 1) };
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function lerpPoint(a: FacePoint, b: FacePoint, t: number): FacePoint {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function drawSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(size * 0.18, -size * 0.18, size, 0);
  ctx.quadraticCurveTo(size * 0.18, size * 0.18, 0, size);
  ctx.quadraticCurveTo(-size * 0.18, size * 0.18, -size, 0);
  ctx.quadraticCurveTo(-size * 0.18, -size * 0.18, 0, -size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBlush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.62);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  gradient.addColorStop(0, `rgba(241, 103, 120, ${alpha})`);
  gradient.addColorStop(0.55, `rgba(241, 103, 120, ${alpha * 0.55})`);
  gradient.addColorStop(1, "rgba(241, 103, 120, 0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Gambar efek AR di atas kanvas. `mapPoint` memetakan koordinat landmark
 * (0–1 pada frame video) ke koordinat kanvas target.
 */
export function drawFaceArEffect(
  ctx: CanvasRenderingContext2D,
  effect: FaceArEffectValue,
  landmarks: readonly FaceLandmark[] | null | undefined,
  mapPoint: FacePointMapper,
): void {
  if (effect === "none") return;
  if (!landmarks || landmarks.length < FACE_LANDMARK_COUNT) return;

  const pointCache = new Map<number, FacePoint>();
  const point = (index: number): FacePoint => {
    const cached = pointCache.get(index);
    if (cached) return cached;
    const landmark = landmarks[index] ?? landmarks[0];
    const mapped = mapPoint(landmark.x, landmark.y);
    pointCache.set(index, mapped);
    return mapped;
  };
  const avg = (indices: number[]): FacePoint =>
    centroid(indices.map((index) => point(index)));

  const eyeRight = avg([33, 133, 159, 145]);
  const eyeLeft = avg([362, 263, 386, 374]);
  const eyeA = eyeLeft.x <= eyeRight.x ? eyeLeft : eyeRight;
  const eyeB = eyeLeft.x <= eyeRight.x ? eyeRight : eyeLeft;
  const eyeMid = midpoint(eyeA, eyeB);
  const eyeDistance = Math.max(1, distance(eyeA, eyeB));
  const angle = Math.atan2(eyeB.y - eyeA.y, eyeB.x - eyeA.x);

  const top = point(10);
  const chin = point(152);
  const cheekLeft = point(234);
  const cheekRight = point(454);
  const center = centroid([top, chin, cheekLeft, cheekRight]);
  const faceWidth = Math.max(1, distance(cheekLeft, cheekRight));
  const faceHeight = Math.max(1, distance(top, chin));

  if (faceWidth < 12 || faceHeight < 12) return;

  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const toLocal = (mapped: FacePoint): FacePoint => {
    const dx = mapped.x - center.x;
    const dy = mapped.y - center.y;
    return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
  };
  const localPoint = (index: number): FacePoint => toLocal(point(index));

  const nose = localPoint(1);
  const mouthTop = localPoint(13);
  const mouthBottom = localPoint(14);
  const eyeMidLocal = toLocal(eyeMid);
  const eyeLeftLocal = toLocal(eyeA);
  const eyeRightLocal = toLocal(eyeB);
  const topLocal = toLocal(top);
  const width = faceWidth;
  const height = faceHeight;

  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(angle);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (effect === "glasses") {
    const d = eyeDistance;
    const lensWidth = d * 0.74;
    const lensHeight = d * 0.62;
    const lensRadius = d * 0.24;
    const leftX = -d * 0.5;
    const rightX = d * 0.5;

    ctx.save();
    ctx.translate(eyeMidLocal.x, eyeMidLocal.y);
    ctx.strokeStyle = "#1B0D0B";
    ctx.lineWidth = Math.max(2, d * 0.075);

    /* Tangkai kacamata ke arah pelipis. */
    ctx.beginPath();
    ctx.moveTo(leftX - lensWidth / 2, -d * 0.03);
    ctx.lineTo(-d * 1.16, -d * 0.14);
    ctx.moveTo(rightX + lensWidth / 2, -d * 0.03);
    ctx.lineTo(d * 1.16, -d * 0.14);
    ctx.stroke();

    /* Jembatan hidung. */
    ctx.beginPath();
    ctx.moveTo(leftX + lensWidth / 2, -d * 0.07);
    ctx.quadraticCurveTo(0, -d * 0.24, rightX - lensWidth / 2, -d * 0.07);
    ctx.stroke();

    for (const lensX of [leftX, rightX]) {
      const lensGradient = ctx.createLinearGradient(
        0,
        -lensHeight / 2,
        0,
        lensHeight / 2,
      );
      lensGradient.addColorStop(0, "rgba(22, 16, 20, 0.88)");
      lensGradient.addColorStop(1, "rgba(74, 46, 56, 0.58)");
      roundedRectPath(
        ctx,
        lensX - lensWidth / 2,
        -lensHeight / 2,
        lensWidth,
        lensHeight,
        lensRadius,
      );
      ctx.fillStyle = lensGradient;
      ctx.fill();
      ctx.lineWidth = Math.max(2, d * 0.085);
      ctx.strokeStyle = "#1B0D0B";
      ctx.stroke();

      ctx.save();
      roundedRectPath(
        ctx,
        lensX - lensWidth / 2,
        -lensHeight / 2,
        lensWidth,
        lensHeight,
        lensRadius,
      );
      ctx.clip();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
      ctx.lineWidth = Math.max(1.5, d * 0.04);
      ctx.beginPath();
      ctx.moveTo(lensX - lensWidth * 0.28, -lensHeight * 0.28);
      ctx.lineTo(lensX - lensWidth * 0.02, -lensHeight * 0.4);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  } else if (effect === "cat") {
    const earColor = "#3B211B";
    const innerColor = "#F4A7B9";

    for (const side of [-1, 1]) {
      const baseOuter: FacePoint = {
        x: side * width * 0.42,
        y: topLocal.y + height * 0.13,
      };
      const baseInner: FacePoint = {
        x: side * width * 0.1,
        y: topLocal.y + height * 0.04,
      };
      const tip: FacePoint = {
        x: side * width * 0.36,
        y: topLocal.y - height * 0.3,
      };
      const earCenter = centroid([baseOuter, baseInner, tip]);

      ctx.beginPath();
      ctx.moveTo(baseOuter.x, baseOuter.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(baseInner.x, baseInner.y);
      ctx.closePath();
      ctx.fillStyle = earColor;
      ctx.fill();
      ctx.lineWidth = Math.max(1, width * 0.012);
      ctx.strokeStyle = "rgba(20, 10, 8, 0.28)";
      ctx.stroke();

      const innerA = lerpPoint(baseOuter, earCenter, 0.42);
      const innerB = lerpPoint(baseInner, earCenter, 0.42);
      const innerTip = lerpPoint(tip, earCenter, 0.5);
      ctx.beginPath();
      ctx.moveTo(innerA.x, innerA.y);
      ctx.lineTo(innerTip.x, innerTip.y);
      ctx.lineTo(innerB.x, innerB.y);
      ctx.closePath();
      ctx.fillStyle = innerColor;
      ctx.fill();
    }

    /* Belang kecil di dahi. */
    ctx.strokeStyle = "rgba(59, 33, 27, 0.55)";
    ctx.lineWidth = Math.max(1.5, width * 0.022);
    for (const offset of [-0.07, 0, 0.07]) {
      ctx.beginPath();
      ctx.moveTo(offset * width, topLocal.y + height * 0.06);
      ctx.lineTo(offset * width * 1.3, topLocal.y + height * 0.16);
      ctx.stroke();
    }

    /* Hidung segitiga pink. */
    const noseWidth = width * 0.13;
    const noseHeight = height * 0.075;
    ctx.beginPath();
    ctx.moveTo(nose.x - noseWidth / 2, nose.y - noseHeight * 0.35);
    ctx.quadraticCurveTo(
      nose.x,
      nose.y - noseHeight * 0.5,
      nose.x + noseWidth / 2,
      nose.y - noseHeight * 0.35,
    );
    ctx.quadraticCurveTo(
      nose.x + noseWidth * 0.36,
      nose.y + noseHeight * 0.5,
      nose.x,
      nose.y + noseHeight * 0.7,
    );
    ctx.quadraticCurveTo(
      nose.x - noseWidth * 0.36,
      nose.y + noseHeight * 0.5,
      nose.x - noseWidth / 2,
      nose.y - noseHeight * 0.35,
    );
    ctx.closePath();
    ctx.fillStyle = "#F47C8F";
    ctx.fill();
    ctx.strokeStyle = "rgba(120, 30, 50, 0.35)";
    ctx.lineWidth = Math.max(1, width * 0.01);
    ctx.stroke();

    /* Kumis. */
    ctx.strokeStyle = "rgba(255, 255, 255, 0.86)";
    ctx.lineWidth = Math.max(1.4, width * 0.011);
    for (const side of [-1, 1]) {
      for (const [index, dy] of [
        [0, -0.02],
        [1, 0.035],
        [2, 0.09],
      ] as const) {
        const startX = nose.x + side * width * 0.14;
        const startY = nose.y + height * 0.04 + (index - 1) * height * 0.025;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(
          nose.x + side * width * 0.32,
          nose.y + dy * height - height * 0.01,
          nose.x + side * width * 0.5,
          nose.y + dy * height,
        );
        ctx.stroke();
      }
    }

    drawBlush(ctx, -width * 0.28, nose.y + height * 0.12, width * 0.14, 0.34);
    drawBlush(ctx, width * 0.28, nose.y + height * 0.12, width * 0.14, 0.34);
  } else if (effect === "bunny") {
    const earLength = height * 0.56;
    const earWidth = width * 0.2;
    const anchorY = topLocal.y + height * 0.07;

    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * width * 0.19, anchorY);
      ctx.rotate(side * 0.13);

      ctx.beginPath();
      ctx.ellipse(0, -earLength / 2, earWidth / 2, earLength / 2, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#FFF8F1";
      ctx.fill();
      ctx.lineWidth = Math.max(1, width * 0.012);
      ctx.strokeStyle = "rgba(96, 64, 54, 0.3)";
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(
        0,
        -earLength * 0.54,
        earWidth * 0.24,
        earLength * 0.32,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = "#F7B6C8";
      ctx.fill();
      ctx.restore();
    }

    /* Hidung pink. */
    ctx.beginPath();
    ctx.ellipse(
      nose.x,
      nose.y,
      width * 0.06,
      height * 0.04,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = "#F58AA0";
    ctx.fill();
    ctx.strokeStyle = "rgba(130, 40, 62, 0.3)";
    ctx.lineWidth = Math.max(1, width * 0.009);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(
      nose.x - width * 0.018,
      nose.y - height * 0.012,
      width * 0.016,
      height * 0.011,
      -0.4,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fill();

    /* Gigi kelinci. */
    const toothTop = mouthBottom.y + height * 0.012;
    const toothWidth = width * 0.058;
    const toothHeight = height * 0.085;
    for (const side of [-1, 1]) {
      roundedRectPath(
        ctx,
        mouthBottom.x + side * toothWidth - toothWidth / 2,
        toothTop,
        toothWidth,
        toothHeight,
        Math.max(1, toothWidth * 0.24),
      );
      ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
      ctx.fill();
      ctx.strokeStyle = "rgba(110, 74, 74, 0.35)";
      ctx.lineWidth = Math.max(1, width * 0.008);
      ctx.stroke();
    }

    drawBlush(ctx, -width * 0.28, nose.y + height * 0.13, width * 0.14, 0.38);
    drawBlush(ctx, width * 0.28, nose.y + height * 0.13, width * 0.14, 0.38);
  } else if (effect === "makeup") {
    const eyeliner = ["#3A171E"];
    const upperRightLid = [33, 246, 161, 160, 159, 158, 157, 173, 133];
    const upperLeftLid = [362, 398, 384, 385, 386, 387, 388, 466, 263];

    /* Eyeshadow lembut di atas kelopak. */
    for (const eye of [eyeLeftLocal, eyeRightLocal]) {
      ctx.save();
      ctx.translate(eye.x, eye.y - height * 0.035);
      ctx.scale(1, 0.42);
      const shadowRadius = width * 0.17;
      const gradient = ctx.createRadialGradient(
        0,
        0,
        shadowRadius * 0.15,
        0,
        0,
        shadowRadius,
      );
      gradient.addColorStop(0, "rgba(224, 92, 138, 0.42)");
      gradient.addColorStop(0.6, "rgba(224, 92, 138, 0.2)");
      gradient.addColorStop(1, "rgba(224, 92, 138, 0)");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(0, 0, shadowRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* Eyeliner mengikuti kelopak atas. */
    ctx.strokeStyle = eyeliner[0];
    ctx.lineWidth = Math.max(1.4, width * 0.015);
    for (const lid of [upperRightLid, upperLeftLid]) {
      ctx.beginPath();
      lid.forEach((index, lidIndex) => {
        const p = localPoint(index);
        if (lidIndex === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();

      const first = localPoint(lid[0]);
      const last = localPoint(lid[lid.length - 1]);
      const outer = Math.abs(first.x) >= Math.abs(last.x) ? first : last;
      const direction = Math.sign(outer.x) || 1;
      ctx.beginPath();
      ctx.moveTo(outer.x, outer.y);
      ctx.quadraticCurveTo(
        outer.x + direction * width * 0.03,
        outer.y - height * 0.005,
        outer.x + direction * width * 0.055,
        outer.y - height * 0.03,
      );
      ctx.stroke();
    }

    /* Blush di pipi. */
    drawBlush(ctx, -width * 0.27, nose.y + height * 0.14, width * 0.18, 0.42);
    drawBlush(ctx, width * 0.27, nose.y + height * 0.14, width * 0.18, 0.42);

    /* Lip tint mengikuti kontur bibir. */
    const outerLip = [
      61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17,
      84, 181, 91, 146,
    ];
    const lipGradient = ctx.createLinearGradient(
      0,
      mouthTop.y,
      0,
      mouthBottom.y,
    );
    lipGradient.addColorStop(0, "rgba(214, 64, 108, 0.58)");
    lipGradient.addColorStop(1, "rgba(178, 38, 82, 0.62)");
    ctx.beginPath();
    outerLip.forEach((index, lipIndex) => {
      const p = localPoint(index);
      if (lipIndex === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = lipGradient;
    ctx.fill();
    ctx.strokeStyle = "rgba(120, 22, 52, 0.32)";
    ctx.lineWidth = Math.max(1, width * 0.009);
    ctx.stroke();

    /* Kilap bibir + highlight hidung. */
    ctx.beginPath();
    ctx.ellipse(
      midpoint(mouthTop, mouthBottom).x - width * 0.015,
      midpoint(mouthTop, mouthBottom).y + height * 0.012,
      width * 0.045,
      height * 0.012,
      -0.15,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = "rgba(255, 255, 255, 0.38)";
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(
      nose.x,
      nose.y - height * 0.01,
      width * 0.025,
      height * 0.018,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    ctx.fill();

    /* Kilau kecil di pelipis. */
    drawSparkle(ctx, width * 0.33, topLocal.y + height * 0.22, width * 0.04, "rgba(255, 255, 255, 0.85)");
    drawSparkle(ctx, -width * 0.36, topLocal.y + height * 0.32, width * 0.03, "rgba(255, 232, 240, 0.85)");
  } else if (effect === "crown") {
    const baseY = topLocal.y + height * 0.09;
    const crownHalf = width * 0.34;
    const peakY = baseY - height * 0.28;
    const valleyY = baseY - height * 0.1;

    const path: FacePoint[] = [
      { x: -crownHalf, y: baseY },
      { x: -crownHalf * 1.08, y: peakY },
      { x: -crownHalf * 0.62, y: valleyY },
      { x: -crownHalf * 0.42, y: peakY - height * 0.04 },
      { x: -crownHalf * 0.16, y: valleyY },
      { x: 0, y: peakY - height * 0.07 },
      { x: crownHalf * 0.16, y: valleyY },
      { x: crownHalf * 0.42, y: peakY - height * 0.04 },
      { x: crownHalf * 0.62, y: valleyY },
      { x: crownHalf * 1.08, y: peakY },
      { x: crownHalf, y: baseY },
    ];

    const goldGradient = ctx.createLinearGradient(0, peakY, 0, baseY);
    goldGradient.addColorStop(0, "#FFF0A8");
    goldGradient.addColorStop(0.55, "#E6A92E");
    goldGradient.addColorStop(1, "#B77314");

    ctx.beginPath();
    path.forEach((p, index) => {
      if (index === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = goldGradient;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, width * 0.015);
    ctx.strokeStyle = "#8A5812";
    ctx.stroke();

    /* Pita bawah mahkota. */
    roundedRectPath(
      ctx,
      -crownHalf * 1.02,
      baseY - height * 0.105,
      crownHalf * 2.04,
      height * 0.11,
      height * 0.035,
    );
    ctx.fillStyle = "#F2C14E";
    ctx.fill();
    ctx.strokeStyle = "#8A5812";
    ctx.lineWidth = Math.max(1.2, width * 0.011);
    ctx.stroke();

    /* Permata. */
    const jewels: Array<{ point: FacePoint; color: string; radius: number }> = [
      { point: { x: -crownHalf * 1.08, y: peakY }, color: "#D64545", radius: 0.045 },
      { point: { x: 0, y: peakY - height * 0.07 }, color: "#D64545", radius: 0.055 },
      { point: { x: crownHalf * 1.08, y: peakY }, color: "#D64545", radius: 0.045 },
      { point: { x: 0, y: baseY - height * 0.05 }, color: "#38A3A5", radius: 0.038 },
    ];
    for (const jewel of jewels) {
      ctx.beginPath();
      ctx.arc(
        jewel.point.x,
        jewel.point.y,
        width * jewel.radius,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = jewel.color;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = Math.max(1, width * 0.006);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(
        jewel.point.x - width * jewel.radius * 0.3,
        jewel.point.y - width * jewel.radius * 0.3,
        width * jewel.radius * 0.28,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.fill();
    }

    drawSparkle(ctx, -crownHalf * 1.35, peakY - height * 0.02, width * 0.035, "rgba(255, 240, 168, 0.9)");
    drawSparkle(ctx, crownHalf * 1.3, peakY + height * 0.05, width * 0.028, "rgba(255, 240, 168, 0.9)");
  }

  ctx.restore();
}
