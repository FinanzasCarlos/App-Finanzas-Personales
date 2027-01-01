/* Interpretación con IA gratuita (Groq, modelo Llama). Solo se envían la frase y unos ejemplos del histórico SIN importes. */
(function (root) {
  "use strict";
  const LSK = "fin_groq_key", LSF = "fin_ia_on";
  const getKey = () => { try { return localStorage.getItem(LSK) || ""; } catch (e) { return ""; } };
  const setKey = (k) => { try { k ? localStorage.setItem(LSK, k.trim()) : localStorage.removeItem(LSK); } catch (e) { /* */ } };
  const iaOn = () => { try { return localStorage.getItem(LSF) !== "0"; } catch (e) { return true; } };
  const setIaOn = (v) => { try { localStorage.setItem(LSF, v ? "1" : "0"); } catch (e) { /* */ } };
  const P = () => root.FinParser, norm = (s) => P().norm(s);
  const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const numEs = (v) => { if (typeof v === "number") return v; let t = String(v == null ? "" : v).trim().replace(/\s/g, "").replace("€", ""); if (!t) return NaN; if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ""); if (t.includes(",") && t.includes(".")) t = t.replace(/\./g, "").replace(",", "."); else if (t.includes(",")) t = t.replace(",", "."); return Number(t); };

  const SYSTEM0 = `Eres el asistente de un libro de finanzas personales (España, euros). Conviertes una frase dictada en movimientos. Responde SOLO con un objeto JSON válido, sin texto fuera del JSON, con esta forma:
{"movimientos":[{"fecha":"YYYY-MM-DD","cuenta":"","tipo":"Gasto|Ingreso|Reembolso|Traspaso","categoria":"","concepto":"","importe":0,"mesCobee":"YYYY-MM o vacío","inmueble":"","traspaso":"t1 o vacío","inversion":"","vinculado":"","revisar":false,"nota":""}],"valores":[{"inversion":"","mes":"YYYY-MM","valor":0}],"valoresInmueble":[{"inmueble":"","mes":"YYYY-MM","valor":0}],"dudas":[]}
REGLAS
1. Signo del importe: Gasto negativo; Ingreso positivo; Reembolso positivo; Traspaso = DOS movimientos con el mismo "traspaso" (ej. "t1"): uno negativo en la cuenta de origen y otro positivo en la de destino, misma fecha y mismo concepto, categoria vacía.
2. "cuenta" y "categoria" deben ser EXACTAMENTE un valor de las listas dadas. "Imagin" significa "Imagin 1" salvo que diga "ahorro". Si el usuario no dice la cuenta, elige la más probable según los ejemplos y pon revisar=true.
3. Clasifica por categoría fijándote en los ejemplos del histórico con conceptos parecidos (son de este mismo usuario). Si nada encaja, categoria "Sin categorizar" y revisar=true.
4. "concepto": 2 a 5 palabras, NO copies la frase entera. Imita el formato de los ejemplos parecidos (nombres propios, paréntesis, mes y año tipo "Nómina PwC Diciembre 2026" o "Pago luz Felipe Rinaldi noviembre 2026"). Si el concepto lleva mes, usa el mes que diga el usuario; si no lo dice, repite el desfase que tengan los ejemplos respecto a su fecha.
5. "fecha": formato ISO. Usa la fecha de hoy que se te da para "hoy", "ayer", "el lunes", "el 15", etc. Si no dice fecha, hoy.
6. Tarjeta Cobee: un gasto pagado con Cobee es cuenta "Cobee", tipo Gasto, "mesCobee" = el mes que diga el usuario o, si no, el mes de la fecha (YYYY-MM). Si ese gasto con Cobee se compensa con dietas, o el usuario dice que reste de "Otros ingresos", es UNA sola fila: cuenta "Cobee", tipo "Ingreso", categoria "Otros ingresos", importe NEGATIVO, con mesCobee.
7. Comida pagada con otra cuenta que la empresa devolverá como dieta: una fila tipo Ingreso, categoria "Otros ingresos", importe NEGATIVO, en esa cuenta.
8. Reembolso: alguien devuelve parte o todo de un gasto: tipo Reembolso, importe positivo, misma categoría que ese gasto. Mira la lista "Gastos candidatos" (id | fecha | cuenta | categoría | concepto | importe | ya devuelto): si el motivo/concepto del reembolso se parece al de uno de ellos y su fecha es cercana (normalmente de los días o semanas previos), pon su id en "vinculado" SIN que el usuario lo diga; si ninguno encaja claramente, déjalo vacío. Prefiere el más reciente y el que aún no esté devuelto del todo. Si en la misma frase se cuenta el gasto y su reembolso, crea las dos filas y en el reembolso pon "vinculado":"fila:N" (N = posición del gasto en la lista, empezando en 1).
9. Traspaso a/desde una cuenta de tipo Inversión (aportación o retirada): dos filas como en la regla 1; en la fila de la cuenta de inversión rellena "inversion" con el nombre EXACTO de la lista de inversiones si se deduce de la frase, o "" si no.
10. El valor de una inversión a fin de mes ("el MSCI World vale 2.100,50") va en "valores" (inversion exacta de la lista, mes YYYY-MM, valor), NO en movimientos. Si dice "el valor de mi cuenta de Trade Republic a final de diciembre es 12.000", es el valor de esa inversión/cuenta: va en "valores" con el mes indicado (año actual si no lo dice; "final de diciembre" = ese mes). Si la cuenta tiene varias inversiones y no queda claro cuál, pon la mejor y añade una duda.
10b. El valor de un inmueble/casa ("el valor de la casa a final de diciembre es 110.000") va en "valoresInmueble" (inmueble = nombre exacto de la lista, o vacío si solo hay uno; mes YYYY-MM; valor), NUNCA en movimientos. Los valores de inversiones e inmuebles jamás son ingreso ni gasto.
11. No inventes datos. Si algo es dudoso: revisar=true, "nota" corta, y añádelo a "dudas" en una frase.
11b. AÑOS Y MESES: un año (2025, 2026, 2027…) o un mes NUNCA son el importe. El importe es la cantidad en euros del gasto. Si el usuario dice el "mes Cobee" (p. ej. "mes Cobee marzo", "Cobee de febrero 2026"), "mesCobee" = ese mes en YYYY-MM (año del movimiento salvo que diga otro) y NO la fecha del movimiento; la fecha del movimiento es solo la de la compra.
12b. Si la categoría es de casa y hay varios inmuebles (lista "Inmuebles"), rellena "inmueble" con el nombre EXACTO del inmueble mencionado; si no se menciona, vacío.
12. Varios movimientos en la frase → varios objetos. "traspaso", "inversion", "vinculado", "mesCobee" y "nota" van vacíos si no aplican.`;

  function contexto(texto, ctx) {
    const hoy = ctx.hoy, d = new Date(hoy + "T12:00:00Z");
    const cuentas = ctx.cuentas.filter((c) => c.cuenta !== "(ajuste)").map((c) => `${c.cuenta} [${c.tipo}]`).join("; ");
    const cats = ["Ingreso", "Fijo", "Variable", "Casa", "Otro"].map((g) => { const l = ctx.listas.filter((x) => x.grupo === g).map((x) => x.cat); return l.length ? `${g}: ${l.join(", ")}` : ""; }).filter(Boolean).join("\n");
    const invs = ctx.invMeta.filter((m) => m.estado !== "Cerrada").map((m) => `${m.nombre} (cuenta ${m.cuenta})`).join("; ");
    const fmt = (r) => `${r.tipo} | ${r.cuenta} | ${r.cat || "-"} | ${r.concepto} | ${r.fecha}`;
    const ej = typeof P().similares === "function" ? P().similares(texto, ctx.datos, 12) : [];
    const extra = []; const tipoCta = (n) => (ctx.cuentas.find((c) => c.cuenta === n) || {}).tipo;
    const push = (arr) => arr.forEach((r) => { if (!ej.includes(r) && !extra.includes(r)) extra.push(r); });
    push(ctx.datos.filter((r) => r.tipo === "Traspaso" && tipoCta(r.cuenta) === "Inversión" && r.importe > 0).slice(-4));
    const TJ = ctx.cuentas.filter((c) => c.tipo === "Tarjeta sin saldo").map((c) => c.cuenta); push(ctx.datos.filter((r) => TJ.includes(r.cuenta)).slice(-3));
    push(ctx.datos.filter((r) => r.tipo === "Ingreso" && r.importe < 0).slice(-3));
    let cand = "";
    if (/devuelv|devolv|devoluc|reembols|bizum|mitad|me paga|me pagan|su parte|a medias|me ha dado|me pasa|me transfier|me debe|dividid/i.test(texto)) {
      const g = rankGastos(ctx, texto, ctx.hoy).slice(0, 8);
      if (g.length) cand = "\nGastos candidatos (id | fecha | cuenta | categoría | concepto | importe | ya devuelto):\n" + g.map((x) => `${x.r.id} | ${x.r.fecha} | ${x.r.cuenta} | ${x.r.cat} | ${x.r.concepto} | ${x.r.importe} | ${x.dev}`).join("\n");
    }
    return `Hoy es ${hoy} (${DIAS[d.getUTCDay()]}).
Cuentas: ${cuentas}
Categorías (grupo: lista):
${cats}
Inmuebles: ${(ctx.inmuebles || []).map((x) => x.nombre).join("; ") || "ninguno"}\nInversiones activas: ${invs}
Ejemplos del histórico (tipo | cuenta | categoría | concepto | fecha):
${ej.concat(extra).map(fmt).join("\n")}${cand}

Frase dictada: «${texto}»`;
  }

  const BASE = "https://api.groq.com/openai/v1";
  const LSM = "fin_groq_model";
  const getModel = () => { try { return localStorage.getItem(LSM) || ""; } catch (e) { return ""; } };
  const setModel = (m) => { try { m ? localStorage.setItem(LSM, m.trim()) : localStorage.removeItem(LSM); } catch (e) { /* */ } };
  async function pedir(url, key, opt) {
    const r = await fetch(url, Object.assign({ headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" } }, opt || {}));
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = null; }
    if (!r.ok) { const e = new Error((j && j.error && j.error.message) || ("Error " + r.status)); e.status = r.status; throw e; }
    return j;
  }
  const EXCL = /whisper|guard|tts|embed|playai|orpheus|safeguard|moderation/i;
  const PREF = [/llama-3\.3-70b/, /gpt-oss-120b/, /llama-4/, /qwen/, /kimi/, /gpt-oss-20b/, /llama-3\.1-8b/, /llama/];
  let cacheMods = null;
  async function candidatos(key) {
    const man = getModel(); let ids = [];
    try { if (!cacheMods) cacheMods = (await pedir(BASE + "/models", key)).data.map((x) => x.id); ids = cacheMods; } catch (e) { if (e.status === 401) throw e; }
    const ok = ids.filter((i) => !EXCL.test(i)), out = [];
    PREF.forEach((p) => ok.filter((i) => p.test(i)).forEach((i) => { if (!out.includes(i)) out.push(i); }));
    ok.forEach((i) => { if (!out.includes(i)) out.push(i); });
    if (!out.length) out.push("llama-3.3-70b-versatile");
    return (man ? [man] : []).concat(out.filter((x) => x !== man)).slice(0, 4);
  }
  async function llamar(key, modelo, mensajes, json) {
    const body = { model: modelo, temperature: 0, max_tokens: 1500, messages: mensajes };
    if (json !== false) body.response_format = { type: "json_object" };
    try { const j = await pedir(BASE + "/chat/completions", key, { method: "POST", body: JSON.stringify(body) }); return j.choices[0].message.content; }
    catch (e) { if (e.status === 400 && json !== false && /response_format|json/i.test(e.message)) return llamar(key, modelo, mensajes, false); throw e; }
  }
  async function conModelo(key, mensajes) {
    const cands = await candidatos(key); let ult = null;
    for (const m of cands) {
      try { return { out: await llamar(key, m, mensajes), modelo: m }; }
      catch (e) { ult = e; if (e.status === 401 || e.status === 403 && !/model/i.test(e.message)) throw e; }
    }
    throw ult || new Error("Sin modelos disponibles");
  }

  function matchLista(v, valores) {
    const n = norm(String(v || "")).trim(); if (!n) return null;
    return valores.find((x) => norm(x) === n) || valores.find((x) => norm(x).replace(/^casa - /, "") === n) || null;
  }

  /* ---- gastos candidatos para vincular un reembolso ---- */
  const dias = (a, b) => (Date.parse(a) - Date.parse(b)) / 864e5;
  function rankGastos(ctx, texto, fecha, cat) {
    const q = new Set(P().tokens(texto + " " + (cat || ""))), out = [];
    for (const r of ctx.datos) {
      if (r.tipo !== "Gasto" || r.cuenta === "(ajuste)") continue;
      const dd = dias(fecha, r.fecha); if (dd < -1 || dd > 120) continue;
      const dt = P().tokens(r.concepto + " " + r.cat); if (!dt.length) continue;
      const common = dt.filter((x) => q.has(x)).length;
      let s = common / Math.max(1, Math.min(dt.length, q.size || 1));
      if (cat && r.cat === cat) s += 0.35;
      s += dd <= 3 ? 0.4 : dd <= 10 ? 0.3 : dd <= 30 ? 0.15 : dd <= 60 ? 0.05 : 0;
      const dev = ctx.datos.filter((x) => x.vinc === r.id).reduce((a, x) => a + x.importe, 0);
      if (dev >= -r.importe - 0.005) continue; // ya devuelto del todo
      out.push({ r, s, common, dd, dev: r2(dev) });
    }
    return out.sort((a, b) => b.s - a.s || a.dd - b.dd);
  }
  /* ---- «mes Cobee» dicho por el usuario ---- */
  const MESN = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const MESRX = "enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sept|sep|set|oct|nov|dic";
  const mesIdx = (w) => { w = w.toLowerCase(); let i = MESN.findIndex((m) => m === w || (w === "setiembre" && m === "septiembre")); if (i < 0) i = MESN.findIndex((m) => m.startsWith(w.slice(0, 3))); return i; };
  function extraerMesTarjeta(texto, nombre) {
    if (!nombre) return { texto, mes: null };
    const N = nombre.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pre = `(?:(?:del?\\s+)?mes\\s+(?:de\\s+|del\\s+)?(?:la\\s+)?(?:tarjeta\\s+)?${N}|${N}\\s+(?:del?\\s+)?(?:mes\\s+)?(?:de\\s+)?)\\s*:?\\s*(?:de\\s+|del\\s+)?`;
    const rxTxt = new RegExp(pre + `(${MESRX})\\b\\.?(?:\\s*(?:de|del)?\\s*(20\\d\\d))?`, "i");
    const rxNum = new RegExp(pre + `(?:(\\d{1,2})[\\/\\-](20\\d\\d)|(20\\d\\d)-(\\d{2}))`, "i");
    let m = texto.match(rxTxt);
    if (m) { const i = mesIdx(m[1]); if (i >= 0) return { texto: texto.replace(m[0], m[0].toLowerCase().startsWith(nombre.toLowerCase()) ? nombre + " " : " ").replace(/\s{2,}/g, " ").trim(), mes: { m: i + 1, y: m[2] ? Number(m[2]) : 0 } }; }
    m = texto.match(rxNum);
    if (m) { const mm = Number(m[1] || m[4]), y = Number(m[2] || m[3]); if (mm >= 1 && mm <= 12) return { texto: texto.replace(m[0], m[0].toLowerCase().startsWith(nombre.toLowerCase()) ? nombre + " " : " ").replace(/\s{2,}/g, " ").trim(), mes: { m: mm, y } }; }
    return { texto, mes: null };
  }
  function resolverMes(mes, fecha) {
    let y = mes.y; if (!y) { y = Number(fecha.slice(0, 4)); const fm = Number(fecha.slice(5, 7)); if (mes.m > fm + 1) y -= 1; }
    return `${y}-${String(mes.m).padStart(2, "0")}`;
  }

  function convertir(json, ctx, texto, mesForzado) {
    const avisos = [], filas = [], invValor = [], inmValor = [];
    const cuentasN = ctx.cuentas.map((c) => c.cuenta), cats = ctx.listas.map((l) => l.cat), invN = ctx.invMeta.map((m) => m.nombre);
    const tipoCta = (n) => (ctx.cuentas.find((c) => c.cuenta === n) || {}).tipo;
    const mov = Array.isArray(json.movimientos) ? json.movimientos : [];
    const gk = {}; let kn = 0;
    mov.forEach((m, i) => {
      let rev = m.revisar === true || m.revisar === "Sí" ? "Sí" : "", nota = String(m.nota || "");
      const tipo = ["Gasto", "Ingreso", "Reembolso", "Traspaso", "Agrupado"].find((t) => norm(t) === norm(m.tipo || "")) || "Gasto";
      let cuenta = matchLista(m.cuenta, cuentasN) || (norm(m.cuenta || "").startsWith("imagin") ? "Imagin 1" : null);
      if (!cuenta) { avisos.push(`Fila ${i + 1}: la cuenta «${m.cuenta || ""}» no existe; elígela.`); cuenta = ""; rev = "Sí"; }
      let cat = tipo === "Traspaso" || tipo === "Agrupado" ? "" : matchLista(m.categoria, cats);
      if (tipo !== "Traspaso" && tipo !== "Agrupado" && !cat) { avisos.push(`Fila ${i + 1}: la categoría «${m.categoria || ""}» no está en tu lista; elígela.`); cat = "Sin categorizar"; rev = "Sí"; }
      let imp = numEs(m.importe); if (!isFinite(imp)) { avisos.push(`Fila ${i + 1}: importe no válido.`); imp = 0; rev = "Sí"; }
      imp = r2(imp);
      if (tipo === "Gasto") imp = -Math.abs(imp); else if (tipo === "Reembolso") imp = Math.abs(imp);
      let fecha = /^\d{4}-\d{2}-\d{2}$/.test(m.fecha || "") ? m.fecha : ctx.hoy; if (!/^\d{4}-\d{2}-\d{2}$/.test(m.fecha || "")) { avisos.push(`Fila ${i + 1}: fecha no entendida; puesta hoy.`); rev = "Sí"; }
      let mesCobee = tipoCta(cuenta) === "Tarjeta sin saldo" ? (mesForzado ? resolverMes(mesForzado, fecha) : /^\d{4}-\d{2}$/.test(m.mesCobee || "") ? m.mesCobee : fecha.slice(0, 7)) : "";
      let grupoKey = null; if (tipo === "Traspaso") { const k = String(m.traspaso || "t1"); if (!gk[k]) gk[k] = "t" + (++kn); grupoKey = gk[k]; }
      let inv; if (tipo === "Traspaso" && tipoCta(cuenta) === "Inversión") { const dela = ctx.invMeta.filter((x) => x.cuenta === cuenta && x.estado !== "Cerrada").map((x) => x.nombre); const q = norm(String(m.inversion || "")).replace(/\s+/g, ""); inv = matchLista(m.inversion, dela) || (q ? dela.find((x) => norm(x).replace(/\s+/g, "").startsWith(q)) : "") || ""; if (!inv) { const l = ctx.invMeta.filter((x) => x.cuenta === cuenta && x.estado !== "Cerrada"); if (l.length === 1) inv = l[0].nombre; } }
      let vinc = null, vincLocal = null; const vs = String(m.vinculado == null ? "" : m.vinculado);
      if (/^fila:\d+$/i.test(vs)) vincLocal = Number(vs.split(":")[1]) - 1; else if (/^\d+$/.test(vs) && ctx.datos.some((d) => d.id === Number(vs))) vinc = Number(vs);
      if (tipo === "Reembolso" && vincLocal == null && vinc == null) {
        const rk = rankGastos(ctx, String(m.concepto || "") + " " + (texto || ""), fecha, cat), b = rk[0];
        if (b && b.s >= 0.7 && b.common > 0 && (!rk[1] || b.s - rk[1].s >= 0.1 || b.dd <= rk[1].dd)) { vinc = b.r.id; if (b.r.cat !== cat) cat = b.r.cat; nota = (nota ? nota + " · " : "") + `vinculado a #${b.r.id} ${b.r.concepto} (${b.r.fecha.split("-").reverse().join("/")})`; }
        else { rev = "Sí"; nota = nota || "indica el gasto que reduce (Vinculado a)"; }
      }
      const inmu = (ctx.inmuebles || []).find((x) => norm(x.nombre) === norm(String(m.inmueble || "")));
      filas.push({ fecha, mesCobee, inmueble: inmu ? inmu.id : undefined, cuenta, tipo, cat, concepto: String(m.concepto || "").trim(), importe: imp, vinc, vincLocal, grupoKey, revisar: rev, filaOrig: null, catAnt: "", _nota: nota, inv });
    });
    filas.forEach((f) => { if (f.vincLocal != null && (f.vincLocal < 0 || f.vincLocal >= filas.length)) f.vincLocal = null; });
    // avisos de traspaso a inversión sin inversión elegida
    filas.forEach((f) => { if (f.tipo === "Traspaso" && tipoCta(f.cuenta) === "Inversión") { if (f.inv === "") avisos.push(`El traspaso toca ${f.cuenta}: elige a qué inversión corresponde (o «No es aportación»).`); else if (f.inv) avisos.push(`Traspaso con ${f.cuenta}: se contará como ${f.importe > 0 ? "aportación a" : "retirada de"} ${f.inv}.`); } });
    const buscaInv = (q) => {
      let r = matchLista(q, invN); if (r) return r;
      const n = norm(String(q || "")).replace(/\s+/g, ""); if (!n) return null;
      const c = ctx.invMeta.filter((x) => { const a = norm(x.nombre).replace(/\s+/g, ""), b = norm(x.cuenta || "").replace(/\s+/g, ""); return a.includes(n) || n.includes(a) || (b && (b.includes(n) || n.includes(b))); });
      const act = c.filter((x) => x.estado !== "Cerrada"); const u = act.length ? act : c;
      if (u.length === 1) return u[0].nombre;
      if (u.length > 1) { avisos.push(`«${q}» tiene varias inversiones (${u.map((x) => x.nombre).join(", ")}); no se ha guardado el valor. Dilo con el nombre de la inversión, p. ej. «el valor de ${u[0].nombre} a final de mes es…».`); return "__amb"; }
      return null;
    };
    (Array.isArray(json.valores) ? json.valores : []).forEach((v) => {
      const inv = buscaInv(v.inversion), val = numEs(v.valor), mes = /^\d{4}-\d{2}$/.test(v.mes || "") ? v.mes : ctx.hoy.slice(0, 7);
      if (inv === "__amb") return; if (!inv || !isFinite(val)) avisos.push(`Valor de inversión no entendido: «${v.inversion || ""}».`); else invValor.push({ inv, mes, valor: r2(val) });
    });
    (Array.isArray(json.valoresInmueble) ? json.valoresInmueble : []).forEach((v) => {
      const lst = ctx.inmuebles || [], q = norm(String(v.inmueble || ""));
      const x = lst.find((i) => norm(i.nombre) === q) || lst.find((i) => q && (norm(i.nombre).includes(q) || q.includes(norm(i.nombre)))) || (lst.length === 1 ? lst[0] : null);
      const val = numEs(v.valor), mes = /^\d{4}-\d{2}$/.test(v.mes || "") ? v.mes : ctx.hoy.slice(0, 7);
      if (!x || !isFinite(val) || val < 0) avisos.push(`Valor de inmueble no entendido: «${v.inmueble || ""}».`); else inmValor.push({ id: x.id, nombre: x.nombre, mes, valor: r2(val) });
    });
    (Array.isArray(json.dudas) ? json.dudas : []).slice(0, 4).forEach((d) => avisos.push("IA: " + d));
    filas.forEach((f) => { if (f.cuenta === "(ajuste)") return; const d = ctx.datos.find((r) => r.fecha === f.fecha && r.cuenta === f.cuenta && Math.abs(r.importe - f.importe) < 0.005); if (d) { f._dup = d.id; avisos.push(`Posible duplicado: ${f.fecha} ${f.cuenta} ${f.importe.toFixed(2).replace(".", ",")} € ya existe (#${d.id} «${d.concepto}»).`); } });
    if (!filas.length && !invValor.length && !inmValor.length) avisos.push("La IA no ha encontrado ningún movimiento en la frase.");
    return { filas, avisos, invAport: [], invValor, inmValor, ia: true };
  }

  async function interpretar(texto, ctx) {
    const key = getKey(); if (!key) throw new Error("Falta la clave de Groq (Inputs → Otros).");
    const T0 = ((ctx.cuentas || []).find((c) => c.tipo === "Tarjeta sin saldo") || {}).cuenta || "";
    const ex = extraerMesTarjeta(texto, T0), txt = ex.texto;
    const msgs = [{ role: "system", content: systemFor(ctx) }, { role: "user", content: contexto(txt, ctx) }];
    const { out } = await conModelo(key, msgs);
    let json; try { json = JSON.parse(out); } catch (e) { const m = out.match(/\{[\s\S]*\}/); if (!m) throw new Error("La IA no devolvió un JSON válido."); json = JSON.parse(m[0]); }
    return convertir(json, ctx, txt, ex.mes);
  }
  async function probar() {
    const key = getKey(); if (!key) throw new Error("Escribe y guarda primero la clave.");
    cacheMods = null;
    const { modelo } = await conModelo(key, [{ role: "system", content: 'Responde solo con JSON: {"ok":true}' }, { role: "user", content: "hola" }]);
    return modelo;
  }
  function systemFor(ctx) {
    const T = (ctx.cuentas || []).filter((c) => c.tipo === "Tarjeta sin saldo").map((c) => c.cuenta);
    let t = SYSTEM0; if (!T.length) t = t.split("\n").filter((l) => !/^(6|7)\. /.test(l)).join("\n"); else t = t.replace(/Cobee/g, T[0]);
    return t;
  }
  root.FinLLM = { interpretar, probar, getModel, setModel, getKey, setKey, iaOn, setIaOn, _contexto: contexto, _convertir: convertir, _extraerMes: extraerMesTarjeta, SYSTEM: SYSTEM0 };
})(window);
