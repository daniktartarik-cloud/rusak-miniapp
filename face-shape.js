// Форма лица по 478 точкам MediaPipe Face Landmarker. Работает только в телефоне клиента: фото никуда не уходит.
// Без DOM — чтобы проверять тестами в node (tests/face_shape.test.mjs).

// Номера точек модели MediaPipe (схема: face_landmarker, 478 точек).
const P = {
  top: 10,          // верх лба (не линия волос — модель её не видит, поэтому «длина» меньше настоящей)
  chin: 152,        // низ подбородка
  noseTip: 1,
  cheekL: 234, cheekR: 454,        // скулы — самое широкое место
  foreheadL: 54, foreheadR: 284,   // лоб по бокам
  jawL: 58, jawR: 288,             // углы нижней челюсти
  chinL: 136, chinR: 365,          // челюсть ближе к подбородку: узко = подбородок острый
};

// Эталоны форм: длина/скулы (r), лоб/скулы (f), углы челюсти/скулы (j), низ челюсти/скулы (t).
// ЧЕРНОВИК: подобраны по одному тестовому лицу (r 1.30, f .88, j .89, t .70 — овал) и общим правилам барберов.
// Уточнить на 10–15 настоящих лицах (шаг 5 плана) — меняются только эти числа.
export const SHAPES = {
  oval:      { name: "овальное",       proto: { r: 1.30, f: 0.88, j: 0.88, t: 0.70 } },
  oblong:    { name: "прямоугольное",  proto: { r: 1.45, f: 0.90, j: 0.92, t: 0.75 } },
  round:     { name: "круглое",        proto: { r: 1.15, f: 0.86, j: 0.88, t: 0.70 } },
  square:    { name: "квадратное",     proto: { r: 1.17, f: 0.90, j: 0.94, t: 0.79 } },
  heart:     { name: "«сердце»",       proto: { r: 1.28, f: 0.93, j: 0.84, t: 0.63 } },
  diamond:   { name: "ромб",           proto: { r: 1.30, f: 0.80, j: 0.84, t: 0.64 } },
};

// Насколько каждая мера «важна»: разница на одну такую величину = 1 единица расстояния до эталона.
const SCALE = { r: 0.07, f: 0.03, j: 0.03, t: 0.04 };
const SURE_GAP = 0.5;      // второй вариант дальше первого меньше чем на это — «не уверены»
const TOO_FAR = 3;         // ни один эталон не близко — тоже «не уверены»
const MAX_YAW = 0.35;      // голова повёрнута вбок больше ~15° (10° ≈ 0.22)
const PITCH_RANGE = [0.47, 0.585]; // «верх лба → нос» / длина лица на фото: прямо ≈ 0.526, ±10° ≈ ±0.037; шире ±15° — наклон
const MIN_CHEEKS_PX = 60;  // лицо слишком мелкое на фото

// points — массив {x, y, z} (доли от ширины/высоты кадра, как отдаёт MediaPipe); width/height — размер фото в пикселях.
export function measure(points, width, height) {
  if (!Array.isArray(points) || points.length < 468 || !(width > 0) || !(height > 0)) return null;
  const px = i => [points[i].x * width, points[i].y * height, (points[i].z || 0) * width];
  const dist = (a, b) => { const p = px(a), q = px(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const cheeks = dist(P.cheekL, P.cheekR), length = dist(P.top, P.chin);
  if (!(cheeks > 0) || !(length > 0)) return null;
  // Поза — по плоской картинке: с глубиной расстояния почти не меняются от наклона, и его не увидеть.
  const flat = (a, b) => { const p = px(a), q = px(b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  const nose = px(P.noseTip), left = px(P.cheekL), right = px(P.cheekR);
  const toLeft = Math.abs(nose[0] - left[0]), toRight = Math.abs(right[0] - nose[0]);
  return {
    r: length / cheeks,
    f: dist(P.foreheadL, P.foreheadR) / cheeks,
    j: dist(P.jawL, P.jawR) / cheeks,
    t: dist(P.chinL, P.chinR) / cheeks,
    yaw: Math.abs(toLeft - toRight) / (toLeft + toRight || 1),
    pitch: flat(P.top, P.noseTip) / (flat(P.top, P.chin) || 1),
    cheeksPx: cheeks,
  };
}

// Можно ли доверять фото. null — можно; иначе код подсказки для экрана.
export function checkPhoto(m) {
  if (!m) return "noface";
  if (m.cheeksPx < MIN_CHEEKS_PX) return "small";
  if (m.yaw > MAX_YAW) return "turned";
  if (m.pitch < PITCH_RANGE[0] || m.pitch > PITCH_RANGE[1]) return "tilted";
  return null;
}

export const PHOTO_HINTS = {
  noface: "Не нашли лицо на фото — попробуй другое",
  small: "Лицо слишком мелкое — сфотографируйся ближе",
  turned: "Голова повёрнута — посмотри прямо в камеру",
  tilted: "Голова наклонена — держи телефон на уровне глаз",
};

// Ближайшая форма. sure=false — показать «похоже на …» и попросить проверить по контурам.
export function classify(m) {
  if (!m) return null;
  const scores = Object.entries(SHAPES).map(([shape, { proto }]) => ({
    shape,
    dist: Math.hypot(...Object.keys(SCALE).map(k => (m[k] - proto[k]) / SCALE[k])),
  })).sort((a, b) => a.dist - b.dist);
  const [best, next] = scores;
  return { shape: best.shape, second: next.shape, sure: next.dist - best.dist >= SURE_GAP && best.dist <= TOO_FAR, scores };
}
