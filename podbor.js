/* ================= Подбор стрижки по форме лица =================
   Селфи → форма лица (определяется в телефоне, фото никуда не уходит) → правка по контурам → 2 вопроса → советы.
   Подключается до основного скрипта index.html: здесь только функции и данные, общие C, $, esc, setBar… берутся оттуда. */

const PODBOR_LIB = "podbor/lib/";

// Картинки: webapp/podbor/<файл>.webp
const STYLES = {
  "crop":        { n: "Французский кроп", img: "hair-crop" },
  "fade-top":    { n: "Фейд с текстурой сверху", img: "hair-fade-top" },
  "pompadour":   { n: "Помпадур", img: "hair-pompadour" },
  "side-part":   { n: "Боковой пробор", img: "hair-side-part" },
  "slick-back":  { n: "Зачёс назад", img: "hair-slick-back" },
  "quiff":       { n: "Квифф", img: "hair-quiff" },
  "buzz":        { n: "Под машинку", img: "hair-buzz" },
  "caesar":      { n: "Цезарь", img: "hair-caesar" },
  "fringe":      { n: "Удлинённая чёлка", img: "hair-fringe" },
  "medium-flow": { n: "Средняя длина", img: "hair-medium-flow" },
};
const BEARDS = {
  "stubble":     { n: "Щетина", img: "beard-stubble" },
  "short-boxed": { n: "Короткая оформленная", img: "beard-short-boxed" },
  "full":        { n: "Полная борода", img: "beard-full" },
  "goatee":      { n: "Эспаньолка", img: "beard-goatee" },
  "long-chin":   { n: "Удлинённая на подбородке", img: "beard-long-chin" },
};

// ЧЕРНОВИК советов по общим правилам барберов — до проверки Игорем и Абдувасытом (на экране пометка).
// hair/beard — по порядку «лучше всего → тоже хорошо»; why — одна фраза, почему.
const TIPS = {
  oval:    { why: "Пропорции сбалансированы — подходит почти всё, можно экспериментировать",
             hair: ["side-part", "quiff", "crop", "pompadour", "slick-back"], beard: ["stubble", "short-boxed", "full"] },
  round:   { why: "Нужны высота сверху и короткие виски — они вытягивают лицо",
             hair: ["pompadour", "quiff", "fade-top", "side-part"], beard: ["long-chin", "goatee", "short-boxed"] },
  square:  { why: "Сильная челюсть — её стоит подчеркнуть или чуть смягчить текстурой",
             hair: ["crop", "fade-top", "side-part", "buzz", "slick-back"], beard: ["stubble", "full", "short-boxed"] },
  oblong:  { why: "Лицо длинное — не добавляем высоты, добавляем ширины по бокам",
             hair: ["fringe", "crop", "caesar", "side-part", "medium-flow"], beard: ["full", "short-boxed", "stubble"] },
  heart:   { why: "Лоб шире подбородка — чёлка прикрывает лоб, борода добавляет объём снизу",
             hair: ["fringe", "medium-flow", "side-part", "crop"], beard: ["full", "short-boxed", "stubble"] },
  diamond: { why: "Широкие скулы — объём у лба и у подбородка выравнивает лицо",
             hair: ["fringe", "crop", "medium-flow", "side-part"], beard: ["full", "short-boxed", "goatee"] },
};
// Гладкие укладки на кудрявых волосах держатся плохо — их не советуем.
const NOT_FOR_CURLY = ["slick-back", "side-part", "pompadour"];
const CURLY_FALLBACK = ["crop", "fade-top", "medium-flow"];
const SPARSE_BEARDS = ["stubble", "goatee"];

// Контуры для ручной правки (viewBox 0 0 60 80)
const SHAPE_PATHS = {
  oval:    "M30 6C45 6 51 21 51 38C51 58 41 74 30 74C19 74 9 58 9 38C9 21 15 6 30 6Z",
  round:   "M30 11C46 11 54 24 54 41C54 59 44 70 30 70C16 70 6 59 6 41C6 24 14 11 30 11Z",
  square:  "M11 14Q11 9 17 9H43Q49 9 49 14L50 56Q50 70 30 70Q10 70 10 56Z",
  oblong:  "M14 8Q14 4 20 4H40Q46 4 46 8L47 62Q46 76 30 76Q14 76 13 62Z",
  heart:   "M8 15Q8 6 18 6H42Q52 6 52 15Q52 40 41 59Q35 74 30 74Q25 74 19 59Q8 40 8 15Z",
  diamond: "M30 6Q37 6 43 21L52 37Q50 50 41 63Q35 74 30 74Q25 74 19 63Q10 50 8 37L17 21Q23 6 30 6Z",
};
const SHAPE_ORDER = ["oval", "round", "square", "oblong", "heart", "diamond"];
const SHAPE_NAMES = { oval: "овальное", round: "круглое", square: "квадратное", oblong: "прямоугольное", heart: "«сердце»", diamond: "ромб" };
const shapeLine = k => k === "diamond" ? "лицо-ромб" : k === "heart" ? "лицо-«сердце»" : `${SHAPE_NAMES[k]} лицо`;

const cap = s => s[0].toUpperCase() + s.slice(1);
// Строка в талоне записи: что клиент выбрал в подборе
const wishText = w => [w.h && STYLES[w.h] && STYLES[w.h].n, w.b && BEARDS[w.b] && "борода: " + BEARDS[w.b].n.toLowerCase()]
  .filter(Boolean).join(", ");
const contour = k => `<svg viewBox="0 0 60 80" aria-hidden="true"><path d="${SHAPE_PATHS[k]}"/></svg>`;
const pic = (img, alt) => `<img src="podbor/${img}.webp" alt="${esc(alt)}" loading="lazy" width="960" height="960">`;

// Состояние подбора живёт в C.podbor: null — подбор закрыт.
function openPodbor() {
  C.wish = null;
  C.podbor = { step: "intro", shape: null, guess: null, second: null, sure: false, hint: "", hair: null, beard: null, photo: null };
  renderClient();
  window.scrollTo(0, 0);
}
function closePodbor() {
  if (C.podbor && C.podbor.photo) URL.revokeObjectURL(C.podbor.photo);
  C.podbor = null;
  renderClient();
  window.scrollTo(0, 0);
}
function podborBack() {
  const p = C.podbor, prev = { shape: "intro", q: "shape", result: "q" }[p.step];
  if (!prev || p.busy) return closePodbor();
  p.step = prev;
  renderClient();
  window.scrollTo(0, 0);
}

function podborTile() {
  return `<button class="repeat podbor-tile" id="podborTile">${pic("hair-crop", "")}
    <span class="txt"><small>Новое</small><span class="what">Подбор стрижки</span>
    <span class="who">По форме лица — по селфи, за минуту</span></span><span class="go">Подобрать</span></button>`;
}

function renderPodbor() {
  const p = C.podbor;
  ({ intro: podborIntro, shape: podborShape, q: podborQuestions, result: podborResult })[p.step]();
  if ($("pback")) $("pback").onclick = podborBack;
}

function podborIntro() {
  const p = C.podbor;
  $("view").innerHTML = `<button class="back" id="pback">← Главная</button>
    <div class="lead"><h1>Подбор <b>стрижки</b></h1><p class="sub">Определим форму лица по селфи и покажем, что подойдёт</p></div>
    <ol class="psteps"><li>Сфотографируйся прямо, лицо целиком, без очков</li><li>Проверь форму лица</li><li>Ответь на два вопроса</li></ol>
    <p class="private">${icon("lock")}<span>Фото не уходит с телефона — мы его не видим и не храним</span></p>
    ${p.busy ? `<p class="pbusy" role="status">${esc(p.busy)}</p>` : ""}
    <p class="error">${esc(p.hint)}</p>
    <input type="file" id="selfie" accept="image/*" capture="user" hidden>`;
  setBar(`<button class="btn ghost" id="manual" ${p.busy ? "disabled" : ""}>Выбрать самому</button>
    <button class="btn" id="shoot" ${p.busy ? "disabled" : ""}>Сделать селфи</button>`);
  $("shoot").onclick = () => $("selfie").click();
  $("manual").onclick = () => { Object.assign(p, { step: "shape", guess: null, hint: "" }); renderClient(); };
  $("selfie").onchange = e => { const file = e.target.files && e.target.files[0]; if (file) detectShape(file); };
}

let landmarker = null; // библиотека грузится один раз, при первом селфи
async function loadLandmarker() {
  if (landmarker) return landmarker;
  const { FilesetResolver, FaceLandmarker } = await import(`./${PODBOR_LIB}vision_bundle.mjs`);
  const files = await FilesetResolver.forVisionTasks(`${PODBOR_LIB}wasm`);
  landmarker = await FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: `${PODBOR_LIB}face_landmarker.task`, delegate: "CPU" },
    runningMode: "IMAGE", numFaces: 1,
  });
  return landmarker;
}

// Фото с телефона бывает 12+ Мп: уменьшаем, чтобы не тратить память и время. Ориентацию EXIF браузер учитывает сам.
async function selfieCanvas(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const k = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * k);
  canvas.height = Math.round(img.naturalHeight * k);
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function detectShape(file) {
  const p = C.podbor;
  if (p.photo) URL.revokeObjectURL(p.photo);
  p.photo = URL.createObjectURL(file);
  Object.assign(p, { busy: landmarker ? "Смотрим на фото…" : "Загружаем распознавание — в первый раз до минуты…", hint: "" });
  renderPodbor();
  try {
    const [shapeLib, detector] = await Promise.all([import("./face-shape.js"), loadLandmarker()]);
    if (C.podbor !== p) return; // пока грузилось, человек ушёл с экрана
    p.busy = "Смотрим на фото…";
    renderPodbor();
    const canvas = await selfieCanvas(p.photo);
    const found = detector.detect(canvas).faceLandmarks[0];
    const m = found ? shapeLib.measure(found, canvas.width, canvas.height) : null;
    const problem = shapeLib.checkPhoto(m);
    if (C.podbor !== p) return;
    p.busy = "";
    if (problem === "noface") { p.hint = shapeLib.PHOTO_HINTS.noface; renderPodbor(); return; }
    const r = shapeLib.classify(m);
    Object.assign(p, { step: "shape", guess: r.shape, second: r.second, sure: r.sure && !problem, shape: r.shape, metrics: { m, r },
                       hint: problem ? shapeLib.PHOTO_HINTS[problem] + ". Или проверь форму по контурам" : "" });
    renderClient();
    window.scrollTo(0, 0);
  } catch (err) {
    console.error(err);
    if (C.podbor !== p) return;
    Object.assign(p, { busy: "", step: "shape", guess: null, hint: "Не получилось распознать на этом телефоне — выбери форму по контурам" });
    renderClient();
  }
}

// Скрытая строка для калибровки эталонов (нажать на миниатюру селфи): Данила присылает скриншоты с этими числами.
function metricsLine({ m, r }) {
  const n = x => x.toFixed(3);
  const top = r.scores.slice(0, 3).map(s => `${SHAPE_NAMES[s.shape]} ${s.dist.toFixed(2)}`).join(" · ");
  return `r ${n(m.r)} f ${n(m.f)} j ${n(m.j)} t ${n(m.t)} · поворот ${n(m.yaw)} наклон ${n(m.pitch)} · ${top}`;
}

function podborShape() {
  const p = C.podbor;
  let lead;
  if (!p.guess) lead = `<h1>Какая у тебя <b>форма лица?</b></h1><p class="sub">Выбери контур, который ближе всего</p>`;
  else if (p.sure) lead = `<h1>Похоже, у тебя <b>${esc(shapeLine(p.guess))}</b></h1><p class="sub">Борода и причёска могут сбить — если не согласен, выбери другой контур</p>`;
  else lead = `<h1>Похоже на <b>${esc(SHAPE_NAMES[p.guess])}</b> или <b>${esc(SHAPE_NAMES[p.second])}</b></h1><p class="sub">Выбери, что ближе — посмотри на фото</p>`;
  $("view").innerHTML = `<button class="back" id="pback">← Назад</button>
    <div class="lead pshape">${p.photo ? `<img class="selfie" id="selfieImg" src="${p.photo}" alt="Твоё фото">` : ""}<div>${lead}</div></div>
    ${p.debug && p.metrics ? `<p class="hint metrics">${esc(metricsLine(p.metrics))}</p>` : ""}
    ${p.hint ? `<p class="error">${esc(p.hint)}</p>` : ""}
    <div class="shapes">${SHAPE_ORDER.map(k => `<button class="shape" data-shape="${k}" aria-pressed="${p.shape === k}">
      ${contour(k)}<span>${esc(SHAPE_NAMES[k])}</span>${p.guess === k ? "<small>по фото</small>" : ""}</button>`).join("")}</div>`;
  onAll("[data-shape]", el => { p.shape = el.dataset.shape; renderPodbor(); });
  if ($("selfieImg")) $("selfieImg").onclick = () => { p.debug = !p.debug; renderPodbor(); };
  setBar(`<button class="btn" id="next" ${p.shape ? "" : "disabled"}>Дальше</button>`);
  $("next").onclick = () => { p.step = "q"; renderClient(); window.scrollTo(0, 0); };
}

function podborQuestions() {
  const p = C.podbor;
  const chips = (key, options) => `<div class="chips">${options.map(([v, label]) =>
    `<button class="chip" data-${key}="${v}" aria-pressed="${p[key] === v}">${label}</button>`).join("")}</div>`;
  $("view").innerHTML = `<button class="back" id="pback">← Назад</button>
    <div class="lead"><h1>Два <b>вопроса</b></h1></div>
    <h2>Волосы</h2>${chips("hair", [["straight", "Прямые"], ["wavy", "Волнистые"], ["curly", "Кудрявые"]])}
    <h2>Борода</h2>${chips("beard", [["thick", "Растёт густо"], ["sparse", "Растёт местами"], ["none", "Не ношу"]])}`;
  onAll("[data-hair]", el => { p.hair = el.dataset.hair; renderPodbor(); });
  onAll("[data-beard]", el => { p.beard = el.dataset.beard; renderPodbor(); });
  setBar(`<button class="btn" id="next" ${p.hair && p.beard ? "" : "disabled"}>Показать стрижки</button>`);
  $("next").onclick = () => { p.step = "result"; renderClient(); window.scrollTo(0, 0); };
}

// Что советуем: до 3 стрижек и до 2 бород с учётом волос и бороды.
function podborPicks(shape, hair, beard) {
  const tip = TIPS[shape];
  let cuts = hair === "curly" ? tip.hair.filter(k => !NOT_FOR_CURLY.includes(k)) : tip.hair.slice();
  if (hair === "curly") CURLY_FALLBACK.forEach(k => cuts.length < 3 && !cuts.includes(k) && cuts.push(k));
  let beards = beard === "none" ? [] : beard === "sparse" ? tip.beard.filter(k => SPARSE_BEARDS.includes(k)) : tip.beard.slice();
  if (beard === "sparse" && !beards.length) beards = ["stubble"];
  return { why: tip.why, cuts: cuts.slice(0, 3), beards: beards.slice(0, 2) };
}

function podborResult() {
  const p = C.podbor, r = podborPicks(p.shape, p.hair, p.beard);
  // Нажатие на карточку — «хочу такую» (уйдёт мастеру в заявке), значок в углу — открыть крупно.
  const card = (kind, key, item, alt) => `<div class="look"><button class="pick" data-pick="${kind}:${key}"
      aria-pressed="${p[kind === "h" ? "pickH" : "pickB"] === key}">${pic(item.img, alt)}<span>${esc(item.n)}</span></button>
    <button class="enlarge" data-zoom="${item.img}" aria-label="Открыть крупно">${icon("expand")}</button></div>`;
  $("view").innerHTML = `<button class="back" id="pback">← Назад</button>
    <div class="lead"><h1>Тебе <b>подойдёт</b></h1><p class="sub">${esc(cap(shapeLine(p.shape)))}. ${esc(r.why)}</p></div>
    <p class="hint picknote">Нажми на то, что нравится, — мастер увидит это в заявке</p>
    <h2>Стрижки</h2><div class="looks">${r.cuts.map(k => card("h", k, STYLES[k], "Стрижка " + STYLES[k].n)).join("")}</div>
    ${r.beards.length ? `<h2>Борода</h2><div class="looks">${r.beards.map(k => card("b", k, BEARDS[k], "Борода " + BEARDS[k].n)).join("")}</div>` : ""}
    <p class="hint draft">Советы — черновик: мастера Русака скоро их проверят. Покажи картинку мастеру — он подстроит под тебя</p>`;
  onAll("[data-pick]", el => {
    const [kind, key] = el.dataset.pick.split(":"), field = kind === "h" ? "pickH" : "pickB";
    p[field] = p[field] === key ? null : key;
    const y = window.scrollY;
    renderPodbor();
    window.scrollTo(0, y);
  });
  onAll("[data-zoom]", el => {
    const zoom = document.createElement("button");
    zoom.className = "zoom";
    zoom.setAttribute("aria-label", "Закрыть фото");
    zoom.innerHTML = `<img src="podbor/${encodeURIComponent(el.dataset.zoom)}.webp" alt="">`;
    zoom.onclick = () => zoom.remove();
    document.body.append(zoom);
  });
  const book = service => {
    if (p.photo) URL.revokeObjectURL(p.photo);
    // Бороду в заявку — только если записываются и на бороду
    // Только то, что сейчас на экране: после «Назад» и других ответов прежний выбор мог пропасть из списка.
    const h = r.cuts.includes(p.pickH) ? p.pickH : undefined, b = r.beards.includes(p.pickB) ? p.pickB : undefined;
    const wish = { h, b: service === "combo" ? b : undefined, f: p.shape };
    Object.assign(C, { podbor: null, tab: "book", barber: null, service: serviceBy(service) ? service : null,
                       pickService: false, day: null, time: null, error: "", wish: wish.h || wish.b ? wish : null });
    renderClient();
    window.scrollTo(0, 0);
  };
  setBar(r.beards.length
    ? `<button class="btn ghost" id="bookCut">Стрижка</button><button class="btn" id="bookCombo">Стрижка + борода</button>`
    : `<button class="btn" id="bookCut">Записаться на стрижку</button>`);
  $("bookCut").onclick = () => book("cut");
  if ($("bookCombo")) $("bookCombo").onclick = () => book("combo");
}
