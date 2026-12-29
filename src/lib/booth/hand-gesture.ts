/**
 * Deteksi gestur "telapak tangan terbuka" untuk tangkapan hands-free.
 * Landmark mengikuti 21 titik tangan MediaPipe Hand Landmarker (0 = pergelangan,
 * 5/9/13/17 = pangkal jari, 8/12/16/20 = ujung jari).
 */
export type HandLandmark = {
  x: number;
  y: number;
  z?: number
}

/** Waktu gestur harus ditahan agar tidak terpicu oleh gerakan sekilas. */
export const HANDS_FREE_HOLD_MS = 550

/** Garis kerangka tangan untuk overlay pratinjau kamera. */
export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
]

type FingerChain = readonly [number, number, number, number]

const PALM_FINGERS: readonly FingerChain[] = [
  [5, 6, 7, 8], // telunjuk
  [9, 10, 11, 12], // tengah
  [13, 14, 15, 16], // manis
  [17, 18, 19, 20], // kelingking
]

/* Ambang dibuat longgar supaya tangan yang miring, agak dekat/jauh dari kamera,
 * atau dibaca dari kamera depan HP tetap dikenali. Minimal 3 dari 4 jari lurus
 * sudah dianggap telapak terbuka (satu jari boleh tertekuk sedikit). */
const STRAIGHT_ANGLE_DEG = 128
const REACH_RATIO = 1.1
const MIN_PALM_SPAN = 0.028
const MIN_EXTENDED_FINGERS = 3

function distance(a: HandLandmark, b: HandLandmark): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.hypot(dx, dy)
}

function angleDeg(a: HandLandmark, b: HandLandmark, c: HandLandmark): number {
  const ax = a.x - b.x
  const ay = a.y - b.y
  const cx = c.x - b.x
  const cy = c.y - b.y
  const denominator = Math.hypot(ax, ay) * Math.hypot(cx, cy)
  if (denominator === 0) return 0
  const cosine = Math.min(1, Math.max(-1, (ax * cx + ay * cy) / denominator))
  return (Math.acos(cosine) * 180) / Math.PI
}

function isFingerExtended(
  landmarks: ReadonlyArray<HandLandmark>,
  [mcp, pip, dip, tip]: FingerChain,
): boolean {
  const straightAtPip =
    angleDeg(landmarks[mcp], landmarks[pip], landmarks[tip]) >=
    STRAIGHT_ANGLE_DEG
  const straightAtDip =
    angleDeg(landmarks[pip], landmarks[dip], landmarks[tip]) >=
    STRAIGHT_ANGLE_DEG
  const reach =
    distance(landmarks[mcp], landmarks[tip]) >
    distance(landmarks[mcp], landmarks[pip]) * REACH_RATIO
  return straightAtPip && straightAtDip && reach
}

/**
 * True bila telapak terbuka menghadap kamera (atau punggung tangan). Ibu jari
 * tidak diwajibkan dan cukup 3 dari 4 jari utama yang lurus agar gestur mudah
 * dikenali dari berbagai sudut dan cahaya.
 */
export function isOpenPalm(
  landmarks: ReadonlyArray<HandLandmark> | null | undefined,
): boolean {
  if (!landmarks || landmarks.length < 21) return false
  const wrist = landmarks[0]
  const middleMcp = landmarks[9]
  if (!wrist || !middleMcp) return false
  if (distance(wrist, middleMcp) < MIN_PALM_SPAN) return false
  let extended = 0
  for (const finger of PALM_FINGERS) {
    if (isFingerExtended(landmarks, finger)) extended += 1
  }
  return extended >= MIN_EXTENDED_FINGERS
}
