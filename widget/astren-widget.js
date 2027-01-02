// ASTREN_WIDGET v2 · widget para la pantalla de inicio (app Scriptable)
// Este archivo lo descarga el pequeño script que copias en Scriptable, así los widgets se actualizan solos.
// Tipo: "__MODE__" (tareas · gastos · resumen · semana · sueno · siguiente · nota).
// Puedes cambiarlo escribiendo uno de esos tipos en «Parámetro» al editar el widget.
// Sirve también en la pantalla de bloqueo (redondo, rectangular o en línea).
// Este código lleva un enlace secreto a tus datos: no lo compartas.
const C0 = (typeof CFG !== "undefined" && CFG) || { URL: "__URL__", KEY: "__KEY__", TOKEN: "__TOKEN__", APP: "__APP__", MODE: "__MODE__" };
const URL_ = C0.URL, KEY = C0.KEY, TOKEN = C0.TOKEN, APP = C0.APP, MODE0 = C0.MODE;
const MODE = (String((typeof args !== "undefined" && args.widgetParameter) || MODE0 || "tareas").trim().toLowerCase().replace(/[^a-z]/g, "")) || "tareas";

/* ---------- paleta ---------- */
const HEX = { ink: "#ffffff", mut: "#8b93a7", faint: "#ffffff", day: "#4fc3ff", day2: "#2a7bff", hab: "#3ee6a0", hab2: "#14b87a",
  task: "#7aa2ff", task2: "#4a6cff", sleep: "#c4b5fd", sleep2: "#8b5cf6", money: "#4fc3ff", money2: "#2348ff", warn: "#ffc24a", warn2: "#f59e0b", late: "#ff7a7a", late2: "#ef4444" };
const col = (h, a) => new Color(h, a == null ? 1 : a);
function useAccent(a) {
  if (!a || !/^#[0-9a-f]{6}$/i.test(a) || a.toLowerCase() === "#2f5bea") return;
  const n = parseInt(a.slice(1), 16), L = (0.2126 * (n >> 16) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255)) / 255; if (L < 0.08) return;
  const lite = mix(a, "#ffffff", 0.35); HEX.day = lite; HEX.day2 = a; HEX.money = lite; HEX.money2 = a;
}
const ink = col(HEX.ink), mut = col(HEX.mut);

/* ---------- fechas y datos ---------- */
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const toMin = t => { if (!t || !/^\d{1,2}:\d{2}/.test(t)) return null; const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const fechaCorta = () => { const n = new Date(); return cap(DIAS[n.getDay()]) + " " + n.getDate(); };

async function load() {
  const fm = FileManager.local(), p = fm.joinPath(fm.documentsDirectory(), "astren-widget.json"), hoy = ymd(new Date());
  try {
    const r = new Request(URL_ + "/rest/v1/rpc/jl_widget");
    r.method = "POST"; r.timeoutInterval = 12;
    r.headers = { apikey: KEY, "Content-Type": "application/json" };
    r.body = JSON.stringify({ t: TOKEN, d: hoy });
    const j = await r.loadJSON();
    if (j && Array.isArray(j.habits)) { fm.writeString(p, JSON.stringify(j)); return j; }
    throw new Error((j && (j.message || j.hint)) || "Sin datos");
  } catch (e) {
    if (fm.fileExists(p)) { const j = JSON.parse(fm.readString(p)); if (j.date === hoy) { j.offline = true; return j; } }
    return { error: String((e && e.message) || e) };
  }
}
function items(j) {
  const out = [];
  j.habits.forEach(h => out.push({ k: "h", id: h.id, name: h.name, time: h.time, done: h.done }));
  j.tasks.forEach(t => out.push({ k: "t", id: t.id, name: t.title, time: t.time, done: t.done, late: t.late }));
  const tv = x => x.time || "99";
  return out.sort((a, b) => (a.done - b.done) || ((b.late ? 1 : 0) - (a.late ? 1 : 0)) || (tv(a) < tv(b) ? -1 : tv(a) > tv(b) ? 1 : 0));
}
function eur(j, n, dec) {
  const c = String((j.config && j.config.currency) || "€").trim() || "€", v = Math.abs(n);
  const s = v.toLocaleString("es-ES", { minimumFractionDigits: dec && v % 1 ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 });
  return (n < 0 ? "−" : "") + (c === "$" || c === "£" ? c + s : s + " " + c);
}
function moneyStats(j) {
  const rows = j.money || [], hoy = ymd(new Date()), g = rows.filter(r => r.type === "gasto");
  const sum = a => a.reduce((x, r) => x + (+r.amount || 0), 0);
  const cats = {}; g.forEach(r => { const k = r.category || "Otros"; cats[k] = (cats[k] || 0) + (+r.amount || 0); });
  // gastos fijos: aparecen en al menos 2 de los 3 meses anteriores y aún no este mes
  const key = r => r.type + "|" + String(r.note || "").trim().toLowerCase().replace(/\s+/g, " ") + "|" + (String(r.note || "").trim() ? "" : r.category);
  const now = new Set(rows.map(key)), seen = {};
  (j.moneyPrev || []).forEach(r => { if (!String(r.note || "").trim() && !["Vivienda", "Servicios", "Sueldo"].includes(r.category)) return; const k = key(r); const x = seen[k] = seen[k] || { ms: new Set(), r }; x.ms.add(String(r.date).slice(0, 7)); if (r.date > x.r.date) x.r = r; });
  const fixed = Object.entries(seen).filter(([k, x]) => x.ms.size >= 2 && !now.has(k)).map(([k, x]) => x.r).sort((a, b) => String(a.date).slice(8).localeCompare(String(b.date).slice(8)));
  const fixOut = sum(fixed.filter(r => r.type === "gasto")), budget = +(j.config && j.config.budget) || 0, out = sum(g);
  const d = new Date(), dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), left = Math.max(1, dim - d.getDate() + 1);
  const perDay = budget && budget > out + fixOut ? Math.floor((budget - out - fixOut) / left) : 0;
  return { out, inc: sum(rows.filter(r => r.type === "ingreso")), today: sum(g.filter(r => r.date === hoy)),
    top: Object.entries(cats).sort((a, b) => b[1] - a[1]), budget, last: g.slice(0, 3), n: rows.length, fixed, fixOut, perDay, left };
}
function sleepToday(j) {
  const s = (j.sleep || []).find(x => x.date === j.date); if (!s || !s.bed || !s.wake) return null;
  let d = toMin(s.wake) - toMin(s.bed); if (d <= 0) d += 1440; return d / 60;
}
function dayLeft(j) {
  const rec = (j.sleep || []).filter(x => x.bed && x.wake), avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
  const t = (j.sleep || []).find(x => x.date === j.date), wakeT = t ? toMin(t.wake) : null;
  const wake = wakeT != null ? wakeT : (avg(rec.map(x => toMin(x.wake)).filter(v => v != null)) ?? 420);
  let bed = avg(rec.map(x => { const m = toMin(x.bed); return m == null ? null : (m < 720 ? m + 1440 : m); }).filter(v => v != null)) ?? 1410;
  if (bed <= wake + 60) bed = wake + 960;
  const n = new Date(), now = n.getHours() * 60 + n.getMinutes(), m = now < wake - 120 ? now + 1440 : now, len = bed - wake;
  const left = Math.max(0, Math.min(len, bed - m)), f = m < wake ? 1 : left / len;
  const hm = x => x >= 60 ? Math.floor(x / 60) + " h" + (x % 60 ? " " + (x % 60) : "") : x + " min";
  return { f, pc: Math.round(f * 100), label: m < wake ? "Aún no empieza" : left <= 0 ? "A descansar" : hm(left) };
}
const hFmt = h => { const H = Math.floor(h), M = Math.round((h - H) * 60); return H + " h" + (M ? " " + M : ""); };

/* ---------- dibujo en alta resolución ---------- */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => pad(Math.round(v + (y[i] - v) * t).toString(16))).join(""); };
function ctx(w, h) { const dc = new DrawContext(); dc.size = new Size(w, h); dc.opaque = false; dc.respectScreenScale = true; return dc; }
// arco con degradado, extremos redondeados y un punto de luz al final
function arc(dc, cx, cy, r, w, a0, sweep, frac, c1, c2) {
  const pt = a => new Point(cx + r * Math.cos(a), cy + r * Math.sin(a)), seg = (p, q, c, lw) => {
    const P = new Path(); P.move(p); P.addLine(q); dc.addPath(P); dc.setStrokeColor(c); dc.setLineWidth(lw); dc.strokePath(); };
  const dot = (p, rad, c) => { dc.setFillColor(c); dc.fillEllipse(new Rect(p.x - rad, p.y - rad, rad * 2, rad * 2)); };
  const N = Math.max(24, Math.ceil(Math.abs(sweep) / (2 * Math.PI) * 180));
  for (let i = 0; i < N; i++) seg(pt(a0 + sweep * i / N), pt(a0 + sweep * (i + 1.4) / N), col(HEX.faint, 0.09), w);
  dot(pt(a0), w / 2, col(HEX.faint, 0.09)); dot(pt(a0 + sweep), w / 2, col(HEX.faint, 0.09));
  const f = Math.max(0, Math.min(1, frac)); if (f <= 0) return;
  const end = a0 + sweep * f, n = Math.max(2, Math.ceil(N * f));
  for (let i = 0; i < n; i++) seg(pt(a0 + sweep * f * i / n), pt(a0 + sweep * f * Math.min(1, (i + 1.5) / n)), col(mix(c1, c2, i / n)), w);
  dot(pt(a0), w / 2, col(c1));
  const e = pt(end); for (let k = 4; k >= 1; k--) dot(e, w / 2 + k * w * 0.32, col(c2, 0.07)); dot(e, w / 2, col(c2)); dot(e, w * 0.16, col("#ffffff", 0.85));
}
// anillo (o varios concéntricos) con texto en el centro
function rings(size, list, center, sub, w) {
  const dc = ctx(size, size), c = size / 2; w = w || size * 0.1; const gap = w * 0.42;
  list.forEach((x, i) => { const r = c - w * 0.9 - i * (w + gap); arc(dc, c, c, r, w, -Math.PI / 2, 2 * Math.PI, x.f, x.c1, x.c2); });
  if (center) {
    dc.setTextAlignedCenter(); dc.setTextColor(ink); dc.setFont(Font.boldRoundedSystemFont(size * (center.length > 5 ? 0.165 : center.length > 4 ? 0.19 : sub ? 0.22 : 0.24)));
    const th = size * 0.3, y = c - th / 2 - (sub ? size * 0.06 : 0); dc.drawTextInRect(center, new Rect(0, y, size, th));
    if (sub) { dc.setTextColor(mut); dc.setFont(Font.mediumRoundedSystemFont(size * 0.1)); dc.drawTextInRect(sub, new Rect(0, y + th * 0.78, size, size * 0.16)); }
  }
  return dc.getImage();
}
// medidor de 270° (para el presupuesto)
function gauge(size, f, c1, c2, center, sub) {
  const dc = ctx(size, size), c = size / 2, w = size * 0.085;
  arc(dc, c, c, c - w * 0.9, w, Math.PI * 0.75, Math.PI * 1.5, f, c1, c2);
  dc.setTextAlignedCenter(); dc.setTextColor(ink); dc.setFont(Font.boldRoundedSystemFont(size * (center.length > 7 ? 0.15 : 0.19)));
  dc.drawTextInRect(center, new Rect(0, c - size * 0.15, size, size * 0.26));
  if (sub) { dc.setTextColor(mut); dc.setFont(Font.mediumRoundedSystemFont(size * 0.09)); dc.drawTextInRect(sub, new Rect(0, c + size * 0.08, size, size * 0.14)); }
  return dc.getImage();
}
function line(wd, f, c1, c2, h) {
  h = h || 4; const dc = ctx(wd, h + 4), y = 2;
  const bg = new Path(); bg.addRoundedRect(new Rect(0, y, wd, h), h / 2, h / 2); dc.addPath(bg); dc.setFillColor(col(HEX.faint, 0.09)); dc.fillPath();
  const fw = Math.max(h, wd * Math.max(0, Math.min(1, f))); if (f > 0) { const N = 30; for (let i = 0; i < N; i++) { const p = new Path(); p.addRoundedRect(new Rect(fw * i / N, y, fw / N + (i === N - 1 ? 0 : 1), h), i === 0 || i === N - 1 ? h / 2 : 0, h / 2); dc.addPath(p); dc.setFillColor(col(mix(c1, c2, i / N))); dc.fillPath(); } }
  return dc.getImage();
}

/* ---------- piezas de texto ---------- */
function T(stack, s, size, color, weight, rounded) {
  const t = stack.addText(String(s)); t.textColor = color || ink; t.lineLimit = 1;
  const F = rounded ? { bold: "boldRoundedSystemFont", semibold: "semiboldRoundedSystemFont", medium: "mediumRoundedSystemFont" } : { bold: "boldSystemFont", semibold: "semiboldSystemFont", medium: "mediumSystemFont" };
  t.font = Font[F[weight] || (rounded ? "regularRoundedSystemFont" : "systemFont")](size);
  return t;
}
function img(stack, image, w, h) { const i = stack.addImage(image); i.imageSize = new Size(w, h || w); return i; }
function centered(w, image, s, h) { const r = w.addStack(); r.addSpacer(); img(r, image, s, h); r.addSpacer(); return r; }
function dotRow(stack, hex, label, value, size) {
  const r = stack.addStack(); r.centerAlignContent(); r.spacing = 7;
  const d = r.addStack(); d.size = new Size(7, 7); d.cornerRadius = 3.5; d.backgroundColor = col(hex);
  T(r, label, size, mut, "medium"); r.addSpacer(); T(r, value, size, ink, "semibold", true); return r;
}
function itemRow(stack, it, size) {
  const r = stack.addStack(); r.centerAlignContent(); r.spacing = 8;
  if (it.id) r.url = runURL({ do: it.k === "h" ? "hab" : "task", id: it.id, n: it.name });
  const hx = it.k === "h" ? HEX.hab : it.late ? HEX.late : HEX.task;
  const d = r.addStack(); d.size = new Size(6, 6); d.cornerRadius = 3; d.backgroundColor = col(hx, it.done ? 0.35 : 1);
  const tm = r.addStack(); tm.size = new Size(size * 2.9, 0); T(tm, it.time || (it.late ? "antes" : "—"), size - 1, it.late ? col(HEX.late) : mut, "medium", true);
  T(r, it.name, size, it.done ? mut : ink, "medium"); r.addSpacer(); return r;
}
function label(w, s) { T(w, s.toUpperCase(), 10, mut, "semibold"); }

/* ---------- fondo según la hora ---------- */
function background(w) {
  const h = new Date().getHours(), g = new LinearGradient();
  const P = h < 6 || h >= 22 ? ["#0a0f1e", "#020305"] : h < 11 ? ["#10213d", "#05080f"] : h < 18 ? ["#0c1a33", "#04060b"] : ["#1f1638", "#06050b"];
  g.colors = [col(P[0]), col(P[1])]; g.locations = [0, 1]; g.startPoint = new Point(0, 0); g.endPoint = new Point(0.6, 1); w.backgroundGradient = g;
}

/* ---------- hábitos y tareas ---------- */
function wTareas(w, j, fam) {
  const hs = j.habits, done = hs.filter(h => h.done).length, total = hs.length, f = total ? done / total : 0;
  const all = items(j), pend = all.filter(i => !i.done), R = [{ f, c1: HEX.hab, c2: HEX.hab2 }];
  const center = total ? done + "/" + total : "—", next = pend[0];
  if (fam === "small") {
    w.addSpacer(); centered(w, rings(96, R, center, "hábitos"), 96); w.addSpacer(10);
    const r = w.addStack(); r.addSpacer();
    r.spacing = 5;
    if (next) { if (next.time) T(r, next.time, 12, mut, "medium", true); T(r, next.name, 12, ink, "semibold"); }
    else T(r, total ? "Todo hecho ✦" : "Día libre", 12, col(HEX.hab), "semibold");
    r.addSpacer(); w.addSpacer();
  } else if (fam === "medium") {
    const s = w.addStack(); s.centerAlignContent(); s.spacing = 18;
    img(s, rings(118, R, center, "hábitos"), 118);
    const r = s.addStack(); r.layoutVertically(); r.spacing = 8;
    T(r, fechaCorta(), 12, mut, "semibold");
    const list = pend.slice(0, 4);
    if (!list.length) T(r, total ? "Todo hecho por hoy ✦" : "Nada pendiente", 14, col(HEX.hab), "semibold");
    list.forEach(it => itemRow(r, it, 13));
    if (pend.length > 4) T(r, "+" + (pend.length - 4) + " más", 11, mut, "medium");
  } else {
    const h = w.addStack(); h.centerAlignContent(); T(h, "Hoy", 22, ink, "bold", true); h.addSpacer(); T(h, fechaCorta(), 12, mut, "semibold");
    w.addSpacer(4); brandLine(w, 306); w.addSpacer(10);
    const s = w.addStack(); s.centerAlignContent(); s.spacing = 20;
    img(s, rings(120, [R[0], { f: j.tasks.length ? j.tasks.filter(t => t.done).length / j.tasks.length : 0, c1: HEX.task, c2: HEX.task2 }], null), 120);
    const r = s.addStack(); r.layoutVertically(); r.spacing = 10;
    dotRow(r, HEX.hab, "Hábitos", center, 14);
    dotRow(r, HEX.task, "Tareas", j.tasks.length ? j.tasks.filter(t => t.done).length + "/" + j.tasks.length : "—", 14);
    dotRow(r, HEX.late, "Atrasadas", String(j.tasks.filter(t => t.late && !t.done).length), 14);
    w.addSpacer(18); label(w, pend.length ? "Pendiente" : "Todo hecho ✦"); w.addSpacer(8);
    pend.slice(0, 6).forEach(it => { itemRow(w, it, 14); w.addSpacer(7); });
    if (pend.length > 6) T(w, "+" + (pend.length - 6) + " más", 11, mut, "medium");
    w.addSpacer();
  }
}

/* ---------- gastos ---------- */
function wGastos(w, j, fam) {
  const m = moneyStats(j), mes = cap(MESES[new Date().getMonth()]), f = m.budget ? m.out / m.budget : 0;
  w.url = runURL({ do: "add", t: "gasto", c: String((j.config && j.config.currency) || "€") });
  const daily = m.budget ? (m.perDay ? eur(j, m.perDay) + " al día" : (m.out > m.budget ? "Te has pasado" : "Sin margen")) : "";
  const fixRow = (stack, r, size) => { const x = stack.addStack(); x.centerAlignContent(); x.spacing = 7; const dd = x.addStack(); dd.size = new Size(6, 6); dd.cornerRadius = 3; dd.backgroundColor = col(r.type === "ingreso" ? HEX.hab : HEX.warn);
    T(x, r.note || r.category, size, ink, "medium"); x.addSpacer(); T(x, (r.type === "ingreso" ? "+" : "") + eur(j, +r.amount), size, mut, "medium", true); };
  const [c1, c2] = !m.budget ? [HEX.money, HEX.money2] : f > 1 ? [HEX.late, HEX.late2] : f > 0.85 ? [HEX.warn, HEX.warn2] : [HEX.money, HEX.money2];
  const rest = m.budget ? (m.budget >= m.out ? "Quedan " + eur(j, m.budget - m.out) : "Te pasas " + eur(j, m.out - m.budget)) : "Este mes";
  const cat = (stack, k, v, wd, size) => { const r = stack.addStack(); r.centerAlignContent(); r.spacing = 6; T(r, k, size, ink, "medium"); r.addSpacer(); T(r, eur(j, v), size, mut, "medium", true); stack.addSpacer(3); img(stack, line(wd, m.top.length ? v / m.top[0][1] : 0, HEX.money, HEX.money2, 4), wd, 8); };
  if (fam === "small") {
    w.addSpacer(); centered(w, gauge(104, m.budget ? f : 0, c1, c2, eur(j, m.out), m.budget ? "de " + eur(j, m.budget) : mes), 104);
    w.addSpacer(8); const r = w.addStack(); r.spacing = 5; r.addSpacer();
    if (daily) { T(r, daily, 12, m.perDay ? ink : col(HEX.late), "semibold", true); } else { T(r, "Hoy", 12, mut, "medium"); T(r, eur(j, m.today, true), 12, ink, "semibold", true); }
    r.addSpacer(); w.addSpacer();
  } else if (fam === "medium") {
    const s = w.addStack(); s.centerAlignContent(); s.spacing = 18;
    img(s, gauge(122, m.budget ? f : 0, c1, c2, eur(j, m.out), m.budget ? "de " + eur(j, m.budget) : mes), 122);
    const r = s.addStack(); r.layoutVertically(); r.spacing = 5;
    if (m.budget) { T(r, "Puedes gastar", 11, mut, "semibold"); T(r, daily, 17, m.perDay ? ink : col(HEX.late), "bold", true); }
    else T(r, mes, 15, ink, "semibold", true);
    r.addSpacer(3);
    const pend = m.fixed.filter(x => x.type === "gasto");
    if (pend.length) { T(r, "PENDIENTE", 9.5, mut, "semibold"); pend.slice(0, 2).forEach(x => fixRow(r, x, 12)); }
    else if (m.top.length) m.top.slice(0, 2).forEach(([k, v]) => cat(r, k, v, 170, 12));
    else T(r, "Sin gastos todavía", 12, mut, "medium");
    const h = r.addStack(); h.spacing = 5; T(h, "Hoy", 11.5, mut, "medium"); T(h, eur(j, m.today, true), 11.5, ink, "semibold", true); h.addSpacer(); T(h, "＋ Añadir", 10.5, col(HEX.money), "semibold");
  } else {
    const h = w.addStack(); h.centerAlignContent(); T(h, "Gastos", 22, ink, "bold", true); h.addSpacer(); T(h, mes, 12, mut, "semibold");
    w.addSpacer(4); brandLine(w, 306); w.addSpacer(6);
    const top = w.addStack(); top.centerAlignContent(); top.spacing = 16;
    img(top, gauge(128, m.budget ? f : 0, c1, c2, eur(j, m.out), m.budget ? "de " + eur(j, m.budget) : "este mes"), 128);
    const tr = top.addStack(); tr.layoutVertically(); tr.spacing = 4;
    if (m.budget) { T(tr, "Puedes gastar", 11, mut, "semibold"); T(tr, daily, 19, m.perDay ? ink : col(HEX.late), "bold", true); T(tr, rest, 12, f > 1 ? col(HEX.late) : mut, "medium", true); }
    else { T(tr, "Este mes", 11, mut, "semibold"); T(tr, eur(j, m.out), 19, ink, "bold", true); }
    if (m.fixOut) T(tr, "Fijos pendientes " + eur(j, m.fixOut), 11, col(HEX.warn), "medium", true);
    w.addSpacer(10);
    const s = w.addStack(); [["Ingresos", eur(j, m.inc), HEX.hab], ["Hoy", eur(j, m.today, true), HEX.ink], ["Balance", eur(j, m.inc - m.out), m.inc - m.out < 0 ? HEX.late : HEX.ink]].forEach(([k, v, hx], i) => {
      if (i) s.addSpacer(); const t = s.addStack(); t.layoutVertically(); t.spacing = 2; T(t, k, 10, mut, "semibold"); T(t, v, 15, col(hx), "semibold", true); });
    w.addSpacer(16);
    const pend = m.fixed.slice(0, 2);
    if (pend.length) { label(w, "Pendiente este mes"); w.addSpacer(6); pend.forEach(x => { fixRow(w, x, 13); w.addSpacer(5); }); w.addSpacer(6); }
    if (m.top.length) { label(w, "Categorías"); w.addSpacer(8); m.top.slice(0, pend.length ? 2 : 3).forEach(([k, v]) => { cat(w, k, v, 306, 13); w.addSpacer(8); }); }
    else T(w, "Aún no hay gastos este mes", 13, mut, "medium");
    w.addSpacer();
  }
}

/* ---------- resumen de Hoy ---------- */
function wResumen(w, j, fam) {
  const hs = j.habits, hd = hs.filter(h => h.done).length, tk = j.tasks.filter(t => !t.late), td = tk.filter(t => t.done).length;
  const goal = +(j.config && j.config.sleepGoal) || 8, sl = sleepToday(j), m = moneyStats(j), dl = dayLeft(j);
  const hr = new Date().getHours(), hi = hr < 6 ? "Buenas noches" : hr < 13 ? "Buenos días" : hr < 21 ? "Buenas tardes" : "Buenas noches";
  const R = [{ f: dl.f, c1: HEX.day, c2: HEX.day2 }, { f: hs.length ? hd / hs.length : 0, c1: HEX.hab, c2: HEX.hab2 }, { f: tk.length ? td / tk.length : 0, c1: HEX.task, c2: HEX.task2 }];
  const V = { dia: dl.pc + "%", hab: hs.length ? hd + "/" + hs.length : "—", tar: tk.length ? td + "/" + tk.length : "—", sue: sl ? hFmt(sl) : "—", gas: m.budget ? Math.round(m.out / m.budget * 100) + "%" : eur(j, m.out) };
  if (fam === "small") {
    w.addSpacer(); centered(w, rings(100, R, null, null, 10), 100); w.addSpacer(10);
    const r = w.addStack(); r.centerAlignContent(); r.spacing = 9; r.addSpacer();
    [[HEX.day, V.dia], [HEX.hab, V.hab], [HEX.task, V.tar]].forEach(([hx, v]) => { const x = r.addStack(); x.centerAlignContent(); x.spacing = 3; const d = x.addStack(); d.size = new Size(5, 5); d.cornerRadius = 2.5; d.backgroundColor = col(hx); T(x, v, 11, ink, "semibold", true); });
    r.addSpacer(); w.addSpacer();
  } else if (fam === "medium") {
    const s = w.addStack(); s.centerAlignContent(); s.spacing = 18;
    img(s, rings(122, R, null, null, 11.5), 122);
    const r = s.addStack(); r.layoutVertically(); r.spacing = 7;
    dotRow(r, HEX.day, "Día", dl.label, 12); dotRow(r, HEX.hab, "Hábitos", V.hab, 12); dotRow(r, HEX.task, "Tareas", V.tar, 12);
    dotRow(r, HEX.sleep, "Sueño", V.sue, 12); dotRow(r, m.budget && m.out > m.budget ? HEX.late : HEX.money, "Gasto", V.gas, 12);
  } else {
    const h = w.addStack(); h.centerAlignContent(); T(h, hi, 22, ink, "bold", true); h.addSpacer(); T(h, fechaCorta(), 12, mut, "semibold");
    w.addSpacer(4); brandLine(w, 306); w.addSpacer(8);
    const s = w.addStack(); s.centerAlignContent(); s.spacing = 20;
    img(s, rings(132, R, null, null, 12.5), 132);
    const c1 = s.addStack(); c1.layoutVertically(); c1.spacing = 8;
    dotRow(c1, HEX.day, "Día", dl.label, 13); dotRow(c1, HEX.hab, "Hábitos", V.hab, 13); dotRow(c1, HEX.task, "Tareas", V.tar, 13);
    dotRow(c1, HEX.sleep, "Sueño", V.sue, 13); dotRow(c1, m.budget && m.out > m.budget ? HEX.late : HEX.money, "Gasto", V.gas, 13);
    w.addSpacer(16);
    const pend = items(j).filter(i => !i.done);
    label(w, pend.length ? "Lo siguiente" : "Todo hecho ✦"); w.addSpacer(8);
    pend.slice(0, 3).forEach(it => { itemRow(w, it, 13); w.addSpacer(6); });
    w.addSpacer();
  }
}


/* ---------- semana de hábitos (cuadrícula) ---------- */
function streakOf(j) {
  const h = (j.hist || []).slice(); let s = 0, i = h.length - 1;
  if (i >= 0 && h[i].n && h[i].done < h[i].n) i--; // hoy aún no cuenta si no está completo
  for (; i >= 0; i--) { const x = h[i]; if (!x.n) continue; if (x.done >= x.n) s++; else break; }
  return s;
}
function heat(cols, rows, cell, gap, hist, todayIdx) {
  const W = cols * cell + (cols - 1) * gap, H = rows * cell + (rows - 1) * gap, dc = ctx(W, H), last = hist.slice(-cols * rows);
  // empieza en lunes para que cada fila sea un día de la semana
  last.forEach((x, k) => {
    const c = Math.floor(k / rows), r = k % rows, f = x.n ? x.done / x.n : -1, isT = k === todayIdx;
    if (k > todayIdx) return;
    const p = new Path(); p.addRoundedRect(new Rect(c * (cell + gap), r * (cell + gap), cell, cell), cell * 0.28, cell * 0.28); dc.addPath(p);
    dc.setFillColor(f < 0 ? col(HEX.faint, 0.05) : f === 0 ? col(HEX.faint, 0.1) : col(mix(HEX.hab2, HEX.hab, f), 0.35 + 0.65 * f)); dc.fillPath();
    if (isT) { dc.addPath(p); dc.setStrokeColor(col("#ffffff", 0.8)); dc.setLineWidth(1.2); dc.strokePath(); }
  });
  return dc.getImage();
}
function wSemana(w, j, fam) {
  const hist = j.hist || [], st = streakOf(j), t = hist[hist.length - 1] || { n: 0, done: 0 };
  // alinea la cuadrícula para que termine hoy y cada columna sea una semana (lunes arriba)
  const dow = (new Date().getDay() + 6) % 7, need = (cols) => hist.slice(-(cols * 7 - (6 - dow)));
  const grid = (cols, cell, gap) => { const want = cols * 7 - (6 - dow), h = need(cols), pre = Array(Math.max(0, want - h.length)).fill({ n: 0, done: 0 }), post = Array(6 - dow).fill({ n: 0, done: 0 });
    return heat(cols, 7, cell, gap, pre.concat(h, post), want - 1); };
  const week = hist.slice(-7), wd = week.reduce((a, x) => a + x.done, 0), wn = week.reduce((a, x) => a + x.n, 0);
  const pct = wn ? Math.round(wd / wn * 100) : 0;
  if (fam === "small") {
    const h = w.addStack(); h.centerAlignContent(); T(h, "🔥 " + st, 18, ink, "bold", true); h.addSpacer(); T(h, pct + "%", 12, col(HEX.hab), "semibold", true);
    T(w, st === 1 ? "día seguido" : "días seguidos", 11, mut, "medium"); w.addSpacer();
    centered(w, grid(7, 10.5, 3), 7 * 10.5 + 6 * 3, 7 * 10.5 + 6 * 3); w.addSpacer(2);
  } else if (fam === "medium") {
    const s = w.addStack(); s.centerAlignContent(); s.spacing = 18;
    const l = s.addStack(); l.layoutVertically(); l.spacing = 3;
    T(l, "Racha", 12, mut, "semibold"); T(l, "🔥 " + st, 30, ink, "bold", true); T(l, st === 1 ? "día seguido" : "días seguidos", 11, mut, "medium");
    l.addSpacer(8); T(l, "Esta semana", 11, mut, "medium"); T(l, pct + "%", 16, col(HEX.hab), "semibold", true);
    s.addSpacer();
    const cols = 10, cell = 13, gap = 3.4; img(s, grid(cols, cell, gap), cols * cell + (cols - 1) * gap, 7 * cell + 6 * gap);
  } else {
    const h = w.addStack(); h.centerAlignContent(); T(h, "Tus hábitos", 22, ink, "bold", true); h.addSpacer(); T(h, "🔥 " + st + (st === 1 ? " día" : " días"), 13, ink, "semibold", true);
    w.addSpacer(14);
    const cols = 10, cell = 24, gap = 5; centered(w, grid(cols, cell, gap), cols * cell + (cols - 1) * gap, 7 * cell + 6 * gap);
    w.addSpacer(14);
    const g = w.addStack(); [["Hoy", t.n ? t.done + "/" + t.n : "—"], ["Semana", pct + "%"], ["Mejor racha", String(bestStreak(hist))]].forEach(([k, v], i) => {
      if (i) g.addSpacer(); const x = g.addStack(); x.layoutVertically(); x.spacing = 2; T(x, k, 10, mut, "semibold"); T(x, v, 16, ink, "semibold", true); });
    w.addSpacer();
  }
}
function bestStreak(h) { let b = 0, c = 0; h.forEach((x, i) => { if (!x.n) return; if (x.done >= x.n) { c++; b = Math.max(b, c); } else if (i < h.length - 1) c = 0; }); return b; }

/* ---------- sueño ---------- */
function sleepWeek(j) {
  const by = {}; (j.sleep || []).forEach(x => { if (x.bed && x.wake) { let d = toMin(x.wake) - toMin(x.bed); if (d <= 0) d += 1440; by[x.date] = d / 60; } });
  const out = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); out.push({ d, h: by[ymd(d)] || 0 }); }
  return out;
}
function bars(wd, ht, vals, goal) {
  const dc = ctx(wd, ht), n = vals.length, gap = wd * 0.05, bw = (wd - gap * (n - 1)) / n, max = Math.max(goal * 1.25, ...vals.map(v => v.h)), lab = 13;
  const gy = ht - lab - (ht - lab) * goal / max;
  for (let x = 0; x < wd; x += 6) { const p = new Path(); p.move(new Point(x, gy)); p.addLine(new Point(Math.min(wd, x + 3), gy)); dc.addPath(p); dc.setStrokeColor(col(HEX.faint, 0.25)); dc.setLineWidth(1); dc.strokePath(); }
  vals.forEach((v, i) => {
    const x = i * (bw + gap), hh = Math.max(bw * 0.5, (ht - lab) * v.h / max), y = ht - lab - hh, last = i === n - 1;
    const p = new Path(); p.addRoundedRect(new Rect(x, v.h ? y : ht - lab - bw * 0.5, bw, v.h ? hh : bw * 0.5), bw / 2, bw / 2); dc.addPath(p);
    dc.setFillColor(v.h ? col(mix(HEX.sleep2, HEX.sleep, Math.min(1, v.h / goal)), last ? 1 : 0.7) : col(HEX.faint, 0.1)); dc.fillPath();
    dc.setTextAlignedCenter(); dc.setTextColor(last ? ink : mut); dc.setFont(Font.mediumRoundedSystemFont(9.5)); dc.drawTextInRect("LMXJVSD"[(v.d.getDay() + 6) % 7], new Rect(x - 2, ht - lab + 1, bw + 4, lab));
  });
  return dc.getImage();
}
function wSueno(w, j, fam) {
  const goal = +(j.config && j.config.sleepGoal) || 8, sl = sleepToday(j), wk = sleepWeek(j), rec = wk.filter(x => x.h), avg = rec.length ? rec.reduce((a, x) => a + x.h, 0) / rec.length : 0;
  const t = (j.sleep || []).find(x => x.date === j.date), R = [{ f: sl ? sl / goal : 0, c1: HEX.sleep, c2: HEX.sleep2 }];
  if (fam === "small") {
    w.addSpacer(); centered(w, rings(96, R, sl ? hFmt(sl) : "—", "anoche"), 96); w.addSpacer(8);
    const r = w.addStack(); r.addSpacer(); T(r, t ? t.bed + " – " + t.wake : "Sin registrar", 11, mut, "medium", true); r.addSpacer(); w.addSpacer();
  } else if (fam === "medium") {
    const s = w.addStack(); s.centerAlignContent(); s.spacing = 16;
    const l = s.addStack(); l.layoutVertically(); l.spacing = 3; l.size = new Size(110, 0);
    T(l, "Anoche", 12, mut, "semibold"); T(l, sl ? hFmt(sl) : "—", 28, ink, "bold", true); T(l, t ? t.bed + " – " + t.wake : "Sin registrar", 11, mut, "medium", true);
    l.addSpacer(8); T(l, "Media semana", 11, mut, "medium"); T(l, avg ? hFmt(avg) : "—", 15, col(HEX.sleep), "semibold", true);
    img(s, bars(190, 116, wk, goal), 190, 116);
  } else {
    const h = w.addStack(); h.centerAlignContent(); T(h, "Sueño", 22, ink, "bold", true); h.addSpacer(); T(h, "Meta " + goal + " h", 12, mut, "semibold");
    w.addSpacer(14);
    const s = w.addStack(); s.centerAlignContent(); s.spacing = 18;
    img(s, rings(110, R, sl ? hFmt(sl) : "—", "anoche"), 110);
    const r = s.addStack(); r.layoutVertically(); r.spacing = 8;
    dotRow(r, HEX.sleep, "Acostarse", t ? t.bed : "—", 13); dotRow(r, HEX.sleep2, "Levantarse", t ? t.wake : "—", 13); dotRow(r, HEX.day, "Media", avg ? hFmt(avg) : "—", 13);
    w.addSpacer(16); label(w, "Últimos 7 días"); w.addSpacer(8);
    img(w, bars(306, 120, wk, goal), 306, 120); w.addSpacer();
  }
}

/* ---------- lo siguiente ---------- */
function nextItems(j) {
  const n = new Date(), now = n.getHours() * 60 + n.getMinutes();
  const pend = items(j).filter(i => !i.done), timed = pend.filter(i => toMin(i.time) != null && toMin(i.time) + 30 >= now);
  return { list: timed.length ? timed.concat(pend.filter(i => toMin(i.time) == null)) : pend, now };
}
function until(it, now) {
  const m = toMin(it.time); if (m == null) return it.late ? "Atrasada" : "Hoy";
  const d = m - now; if (d <= 0) return "Ahora"; if (d < 60) return "En " + d + " min"; const h = Math.floor(d / 60), mm = d % 60; return "En " + h + " h" + (mm ? " " + mm : "");
}
function wSiguiente(w, j, fam) {
  const { list, now } = nextItems(j), it = list[0], hx = it ? (it.k === "h" ? HEX.hab : it.late ? HEX.late : HEX.task) : HEX.hab;
  if (!it) { w.addSpacer(); const r = w.addStack(); r.addSpacer(); T(r, "Todo hecho ✦", fam === "small" ? 16 : 20, col(HEX.hab), "bold", true); r.addSpacer(); w.addSpacer(); return; }
  if (it.id) w.url = runURL({ do: it.k === "h" ? "hab" : "task", id: it.id, n: it.name });
  const accent = w.addStack(); accent.size = new Size(26, 4); accent.cornerRadius = 2; accent.backgroundColor = col(hx);
  w.addSpacer(10);
  T(w, until(it, now), fam === "small" ? 13 : 14, col(hx), "semibold", true);
  const nm = T(w, it.name, fam === "small" ? 20 : 24, ink, "bold", true); nm.lineLimit = 2; nm.minimumScaleFactor = 0.7;
  T(w, (it.time ? it.time + " · " : "") + (it.k === "h" ? "Hábito" : "Tarea"), 12, mut, "medium", true);
  if (fam !== "small") {
    if (fam === "large") w.addSpacer(22); else w.addSpacer(); const rest = list.slice(1, fam === "large" ? 7 : 3);
    if (rest.length) { if (fam === "large") { label(w, "Después"); w.addSpacer(8); } rest.forEach(x => { itemRow(w, x, 13); w.addSpacer(fam === "large" ? 7 : 4); }); }
    if (fam === "large") w.addSpacer();
  } else w.addSpacer();
}

/* ---------- nota fijada ---------- */
function noteLines(n) {
  const ent = s => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  let h = String(n.html || "").replace(/<li[^>]*data-checked="true"[^>]*>/gi, "\n☑︎ ").replace(/<li[^>]*data-checked="false"[^>]*>/gi, "\n○ ").replace(/<li[^>]*>/gi, "\n• ");
  h = h.replace(/<(br|\/p|\/div|\/h\d|\/blockquote|\/pre|\/tr)[^>]*>/gi, "\n").replace(/<[^>]+>/g, "");
  const out = ent(h).split("\n").map(x => x.trim()).filter(Boolean);
  if (out.length && out[0] === (n.title || "").trim()) out.shift();
  return out;
}
function wNota(w, j, fam) {
  const n = j.note;
  if (!n) { w.addSpacer(); T(w, "Sin notas", 15, ink, "bold", true); T(w, "Fija una nota en Astren para verla aquí", 11, mut, "medium").lineLimit = 2; w.addSpacer(); return; }
  const lines = noteLines(n), max = fam === "small" ? 4 : fam === "medium" ? 4 : 13;
  const h = w.addStack(); h.centerAlignContent(); h.spacing = 6;
  const d = h.addStack(); d.size = new Size(4, fam === "small" ? 16 : 18); d.cornerRadius = 2; d.backgroundColor = col(HEX.warn);
  const tt = T(h, n.title || "Nota", fam === "small" ? 14 : 16, ink, "bold", true); h.addSpacer();
  if (fam !== "small") T(h, n.pinned ? "Fijada" : "Última nota", 10, mut, "semibold");
  w.addSpacer(fam === "small" ? 6 : 8);
  if (!lines.length) T(w, "Nota vacía", 12, mut, "medium");
  lines.slice(0, max).forEach(l => { const done = l.startsWith("☑"), t = T(w, l, fam === "small" ? 11.5 : 13, done ? mut : ink, "medium"); t.lineLimit = fam === "large" ? 2 : 1; w.addSpacer(fam === "large" ? 5 : 3); });
  if (lines.length > max) T(w, "+" + (lines.length - max) + " más", 10, mut, "medium");
  w.addSpacer();
}

/* ---------- pantalla de bloqueo ---------- */
function lockRing(f, center, sub) {
  const S = 72, dc = ctx(S, S), c = S / 2, wdt = 6.5;
  arc(dc, c, c, c - wdt, wdt, -Math.PI / 2, 2 * Math.PI, f, "#ffffff", "#ffffff");
  dc.setTextAlignedCenter(); dc.setTextColor(Color.white()); dc.setFont(Font.boldRoundedSystemFont(center.length > 4 ? 13 : center.length > 3 ? 15.5 : 18));
  dc.drawTextInRect(center, new Rect(0, c - (sub ? 15 : 11), S, 22));
  if (sub) { dc.setTextColor(new Color("#ffffff", 0.7)); dc.setFont(Font.mediumRoundedSystemFont(9)); dc.drawTextInRect(sub, new Rect(0, c + 6, S, 12)); }
  return dc.getImage();
}
function lockBar(f) { const W = 150, dc = ctx(W, 6); const b = new Path(); b.addRoundedRect(new Rect(0, 0, W, 6), 3, 3); dc.addPath(b); dc.setFillColor(new Color("#ffffff", 0.25)); dc.fillPath(); if (f > 0) { const p = new Path(); p.addRoundedRect(new Rect(0, 0, Math.max(6, W * Math.min(1, f)), 6), 3, 3); dc.addPath(p); dc.setFillColor(Color.white()); dc.fillPath(); } return dc.getImage(); }
function lock(w, j, fam) {
  const W = Color.white(), M = new Color("#ffffff", 0.7), hs = j.habits, hd = hs.filter(h => h.done).length, m = moneyStats(j), dl = dayLeft(j);
  const { list, now } = nextItems(j), nx = list[0], sl = sleepToday(j), st = streakOf(j), goal = +(j.config && j.config.sleepGoal) || 8;
  const md = MODE.startsWith("gast") ? "g" : MODE.startsWith("res") || MODE === "hoy" ? "r" : MODE.startsWith("sem") || MODE.startsWith("rach") ? "s" : MODE.startsWith("sue") ? "z" : MODE.startsWith("sig") ? "n" : MODE.startsWith("not") ? "o" : "t";
  const D = {
    t: { f: hs.length ? hd / hs.length : 0, c: hs.length ? hd + "/" + hs.length : "—", sub: "hábitos", title: "Hábitos " + (hs.length ? hd + "/" + hs.length : "—"), line: nx ? (nx.time ? nx.time + " " : "") + nx.name : "Todo hecho", inline: "✓ " + hd + "/" + hs.length + (nx ? " · " + (nx.time ? nx.time + " " : "") + nx.name : "") },
    g: { f: m.budget ? m.out / m.budget : 0, c: Math.round(m.out) + "", sub: (j.config.currency || "€"), title: "Gastos " + eur(j, m.out), line: m.budget ? (m.budget >= m.out ? "Quedan " + eur(j, m.budget - m.out) : "Te pasas " + eur(j, m.out - m.budget)) : "Hoy " + eur(j, m.today, true), inline: eur(j, m.out) + (m.budget ? " de " + eur(j, m.budget) : " este mes") },
    r: { f: dl.f, c: dl.pc + "%", sub: "de día", title: "Queda " + dl.label, line: "Hábitos " + (hs.length ? hd + "/" + hs.length : "—") + " · Gasto " + (m.budget ? Math.round(m.out / m.budget * 100) + "%" : eur(j, m.out)), inline: "☀︎ " + dl.pc + "% de día · " + hd + "/" + hs.length },
    s: { f: hs.length ? hd / hs.length : 0, c: "🔥" + st, sub: "racha", title: "Racha 🔥 " + st + (st === 1 ? " día" : " días"), line: "Hoy " + (hs.length ? hd + "/" + hs.length : "—"), inline: "🔥 " + st + (st === 1 ? " día" : " días") },
    z: { f: sl ? sl / goal : 0, c: sl ? Math.floor(sl) + "h" + (Math.round((sl % 1) * 60) ? Math.round((sl % 1) * 60) : "") : "—", sub: "sueño", title: "Anoche " + (sl ? hFmt(sl) : "—"), line: "Meta " + goal + " h", inline: "☾ " + (sl ? hFmt(sl) : "sin registrar") },
    n: { f: 0, c: nx && nx.time ? nx.time : "—", sub: nx ? until(nx, now).replace("En ", "") : "", title: nx ? until(nx, now) : "Todo hecho", line: nx ? nx.name : "", inline: nx ? (nx.time ? nx.time + " " : "") + nx.name : "Todo hecho" },
    o: { f: 0, c: "✎", sub: "", title: j.note ? j.note.title || "Nota" : "Sin notas", line: j.note ? (noteLines(j.note)[0] || "") : "", inline: j.note ? "✎ " + (j.note.title || "Nota") : "Sin notas" }
  }[md];
  if (fam === "accessoryInline") { T(w, D.inline, 12, W, "semibold"); return; }
  if (fam === "accessoryCircular") { const r = w.addStack(); r.addSpacer(); img(r, lockRing(D.f, D.c, D.sub), 72); r.addSpacer(); return; }
  T(w, D.title, 14, W, "bold", true);
  if (md !== "n" && md !== "o") { w.addSpacer(4); img(w, lockBar(D.f), 150, 6); w.addSpacer(4); }
  else w.addSpacer(2);
  const l = T(w, D.line, 12, M, "medium"); l.lineLimit = md === "o" || md === "n" ? 2 : 1;
}

/* ---------- acciones al tocar (se ejecutan en Scriptable) ---------- */
const runURL = q => "scriptable:///run/" + encodeURIComponent(Script.name()) + "?" + Object.entries(q).map(([k, v]) => k + "=" + encodeURIComponent(v)).join("&");
async function rpc(fn, body) {
  const r = new Request(URL_ + "/rest/v1/rpc/" + fn); r.method = "POST"; r.timeoutInterval = 12;
  r.headers = { apikey: KEY, "Content-Type": "application/json" }; r.body = JSON.stringify(body);
  const j = await r.loadJSON(); if (r.response && r.response.statusCode >= 300) throw new Error((j && j.message) || "Error " + r.response.statusCode); return j;
}
const CATS = { gasto: ["Comida", "Vivienda", "Transporte", "Servicios", "Salud", "Ocio", "Educación", "Ropa", "Ahorro", "Otros"], ingreso: ["Sueldo", "Trabajo extra", "Inversiones", "Regalo", "Otros"] };
async function say(title, msg) { const a = new Alert(); a.title = title; if (msg) a.message = msg; a.addAction("Vale"); await a.present(); }
async function action(q) {
  try {
    if (q.do === "hab" || q.do === "task") {
      const j = await rpc("jl_widget_do", { t: TOKEN, act: q.do, ref: q.id, d: ymd(new Date()) });
      await say(j.done ? "✓ Hecho" : "Desmarcado", (q.n || "") + (j.done ? "\nYa está guardado en Astren." : ""));
    } else if (q.do === "add") {
      let type = q.t === "ingreso" ? "ingreso" : "gasto";
      const a = new Alert(); a.title = type === "gasto" ? "Nuevo gasto" : "Nuevo ingreso"; a.message = "Cantidad en " + (q.c || "€");
      const f1 = a.addTextField("0,00", ""); if (f1 && f1.setDecimalPadKeyboard) f1.setDecimalPadKeyboard();
      a.addTextField("Nota (opcional)", "");
      a.addAction("Elegir categoría"); if (type === "gasto") a.addAction("Es un ingreso"); a.addCancelAction("Cancelar");
      let i = await a.presentAlert(); if (i === -1) return;
      if (type === "gasto" && i === 1) type = "ingreso";
      const amt = parseFloat(String(a.textFieldValue(0) || "").replace(",", ".")), note = String(a.textFieldValue(1) || "").trim();
      if (!(amt > 0)) { await say("Falta la cantidad", "Escribe un importe mayor que cero."); return; }
      const cs = CATS[type], s2 = new Alert(); s2.title = "Categoría"; cs.forEach(c => s2.addAction(c)); s2.addCancelAction("Cancelar");
      const k = await s2.presentSheet(); if (k === -1) return;
      await rpc("jl_widget_do", { t: TOKEN, act: "money", d: ymd(new Date()), payload: { type, amount: amt, category: cs[k], note, date: ymd(new Date()) } });
      await say("✓ Guardado", (type === "gasto" ? "Gasto" : "Ingreso") + " de " + amt.toLocaleString("es-ES", { maximumFractionDigits: 2 }) + " " + (q.c || "€") + " en " + cs[k] + ".");
    }
  } catch (e) { await say("No se pudo guardar", String((e && e.message) || e) + (/jl_widget_do|function/i.test(String(e && e.message)) ? "\nVuelve a ejecutar calendario.sql en Supabase." : "")); }
}
function brandLine(w, wd) {
  const dc = ctx(wd, 6); const N = 40;
  for (let i = 0; i < N; i++) { const t = i / (N - 1), a = Math.sin(Math.PI * t); const p = new Path(); p.addRoundedRect(new Rect(wd * i / N, 2.4, wd / N + 0.6, 1.2), 0, 0); dc.addPath(p); dc.setFillColor(col(HEX.day, 0.15 + 0.75 * a)); dc.fillPath(); }
  const i = w.addImage(dc.getImage()); i.imageSize = new Size(wd, 6); return i;
}
function nextRefresh(j) {
  const n = new Date(), now = n.getHours() * 60 + n.getMinutes(); let best = 15;
  (j.habits || []).concat(j.tasks || []).forEach(x => { const m = toMin(x.time); if (m != null && !x.done && m > now && m - now < best) best = Math.max(1, m - now); });
  return new Date(Date.now() + best * 60 * 1000 + 30 * 1000);
}

async function build() {
  const j = await load(), fam = config.widgetFamily || "medium", w = new ListWidget();
  w.url = APP; w.refreshAfterDate = j.error ? new Date(Date.now() + 15 * 60 * 1000) : nextRefresh(j);
  if (!j.error) useAccent(j.config && j.config.accent);
  if (fam.startsWith("accessory")) {
    if (j.error) { T(w, "Astren: sin datos", 12, Color.white(), "semibold"); return w; }
    j.money = j.money || []; j.sleep = j.sleep || []; j.config = j.config || {}; j.hist = j.hist || [];
    w.setPadding(0, 0, 0, 0); lock(w, j, fam); return w;
  }
  background(w);
  const P = fam === "small" ? 12 : 16; w.setPadding(P, P, P, P);
  if (j.error) {
    w.addSpacer(); T(w, "Astren", 15, ink, "bold", true); w.addSpacer(4);
    T(w, "No se pudieron cargar tus datos", 12, ink, "medium").lineLimit = 2; T(w, j.error, 10, mut).lineLimit = 3; w.addSpacer();
    return w;
  }
  j.money = j.money || []; j.sleep = j.sleep || []; j.config = j.config || {};
  j.hist = j.hist || [];
  if (MODE.startsWith("gast") || MODE.startsWith("dinero")) wGastos(w, j, fam);
  else if (MODE.startsWith("res") || MODE === "hoy") wResumen(w, j, fam);
  else if (MODE.startsWith("sem") || MODE.startsWith("rach")) wSemana(w, j, fam);
  else if (MODE.startsWith("sue")) wSueno(w, j, fam);
  else if (MODE.startsWith("sig") || MODE.startsWith("prox")) wSiguiente(w, j, fam);
  else if (MODE.startsWith("not")) wNota(w, j, fam);
  else wTareas(w, j, fam);
  if (j.offline) { const o = w.addStack(); o.addSpacer(); T(o, "sin conexión", 9, mut); o.addSpacer(); }
  return w;
}

const Q = (typeof args !== "undefined" && args.queryParameters) || {};
if (!config.runsInWidget && Q.do) { await action(Q); Script.complete(); }
else {
const widget = await build();
if (config.runsInWidget) Script.setWidget(widget);
else { const f = config.widgetFamily; if (f === "small") await widget.presentSmall(); else if (f === "large") await widget.presentLarge(); else if (f && f.startsWith("accessory")) await widget.presentAccessoryRectangular(); else await widget.presentMedium(); }
Script.complete();
}
