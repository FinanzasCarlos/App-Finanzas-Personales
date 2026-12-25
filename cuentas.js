/* Cuentas guardadas: cambiar entre varias bases de datos (Supabase) desde la misma app. Nunca se guarda ninguna contraseña. */
(function () {
  const LS = window.localStorage, KA = "fin_accounts", KC = "fin_cloud";
  const rd = (k, d) => { try { return JSON.parse(LS.getItem(k) || "null") || d; } catch (e) { return d; } };
  const wr = (k, v) => { try { LS.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } };
  const idDe = (url) => String(url).replace(/^https?:\/\//, "").replace(/[^a-z0-9]/gi, "_");
  const cfg0 = window.FIN_CONFIG || {};
  const puede = cfg0.mode === "local" || cfg0.propia; // solo en la versión que admite conectar una base propia
  const activa = () => { const c = rd(KC, null); return c && c.url ? c : null; };
  const lista = () => rd(KA, []);
  function add(c) {
    const l = lista(), id = idDe(c.url), e = l.find((x) => x.id === id);
    if (e) { e.key = c.key; if (c.name && /^Cuenta \d+$/.test(e.name)) e.name = c.name; } else l.push({ id, name: c.name || "Cuenta " + (l.length + 1), url: c.url, key: c.key });
    wr(KA, l);
  }
  window.FinAccounts = { add, lista, activa };
  if (!puede) return;
  const a0 = activa(); if (a0 && !lista().length) add(a0);
  const act = () => { const a = activa(); return a ? lista().find((x) => x.id === idDe(a.url)) : null; };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function cambiar(id) { if (id === "local") LS.removeItem(KC); else { const x = lista().find((q) => q.id === id); if (!x) return; wr(KC, { url: x.url, key: x.key }); } location.reload(); }
  function cerrar() { const m = document.getElementById("acctModal"); if (m) m.remove(); }
  function abrir(modoAdd) {
    cerrar(); const m = document.createElement("div"); m.id = "acctModal"; const l = lista(), a = act(), local = true;
    const filas = l.map((x) => `<div class="acrow ${a && a.id === x.id ? "on" : ""}"><button class="acname" data-sw="${x.id}">${a && a.id === x.id ? "✓ " : ""}${esc(x.name)}<small>${esc(x.url.replace(/^https:\/\//, ""))}</small></button><button class="acx" data-rn="${x.id}" title="Cambiar nombre">✎</button><button class="acx" data-rm="${x.id}" title="Quitar de la lista">✕</button></div>`).join("");
    m.innerHTML = `<div class="acbox"><h3>Cuentas</h3>${filas || '<p class="muted">Aún no hay cuentas guardadas.</p>'}${local ? `<div class="acrow ${!a ? "on" : ""}"><button class="acname" data-sw="local">${!a ? "✓ " : ""}Solo en este dispositivo<small>datos guardados en este navegador</small></button></div>` : ""}
      <button class="btn sec" id="acAdd">+ Añadir cuenta</button>
      <div id="acForm" style="display:${modoAdd ? "block" : "none"}"><p class="muted" style="margin:8px 0 4px">Datos de la base de Supabase de esa cuenta (los mismos del paso de conexión). La contraseña no se guarda; solo se mantiene la sesión en este dispositivo.</p>
        <input id="ac_name" placeholder="Nombre (ej.: Mi padre)"><input id="ac_url" placeholder="https://abcdefgh.supabase.co" autocapitalize="off"><input id="ac_key" placeholder="Publishable key (sb_publishable_…)" autocapitalize="off"><input id="ac_mail" type="email" placeholder="Correo del usuario" autocapitalize="off"><input id="ac_pass" type="password" placeholder="Contraseña" autocomplete="off"><button class="btn" id="acGo">Añadir y entrar</button></div>
      <p id="acMsg" class="muted"></p><button class="btn sec" id="acClose">Cerrar</button></div>`;
    document.body.appendChild(m);
    m.onclick = async (e) => {
      const t = e.target; if (t === m || t.id === "acClose") return cerrar();
      if (t.closest("[data-sw]")) return cambiar(t.closest("[data-sw]").dataset.sw);
      const rn = t.closest("[data-rn]"); if (rn) { const l2 = lista(), x = l2.find((q) => q.id === rn.dataset.rn), n = prompt("Nombre de la cuenta", x.name); if (n && n.trim()) { x.name = n.trim(); wr(KA, l2); abrir(); pill(); } return; }
      const rm = t.closest("[data-rm]"); if (rm) { const x = lista().find((q) => q.id === rm.dataset.rm); if (x && confirm("¿Quitar «" + x.name + "» de esta lista? Sus datos NO se borran: siguen en su base de datos.")) { wr(KA, lista().filter((q) => q.id !== x.id)); try { LS.removeItem("fin_session_" + x.id); } catch (er) { /* */ } if (a && a.id === x.id) { LS.removeItem(KC); location.reload(); } else { abrir(); pill(); } } return; }
      if (t.id === "acAdd") { document.getElementById("acForm").style.display = "block"; return; }
      if (t.id === "acGo") {
        const g = (i) => document.getElementById(i).value.trim(), msg = document.getElementById("acMsg"), url = g("ac_url").replace(/\/+$/, ""), key = g("ac_key"), mail = g("ac_mail"), pass = document.getElementById("ac_pass").value;
        try {
          if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) throw new Error("La URL debe ser como https://abcdefgh.supabase.co");
          if (/^sb_secret_/.test(key)) throw new Error("Esa es una clave secreta. Usa la «Publishable key».");
          if (!/^sb_publishable_/.test(key) && !/^eyJ/.test(key)) throw new Error("La clave debe ser la «Publishable key»");
          if (!mail || !pass) throw new Error("Escribe correo y contraseña");
          msg.textContent = "Conectando…"; const c = window.FinCloud({ url, key }); await c.signIn(mail, pass);
          const ya = await c.loadAll(); if (!ya) throw new Error("Esa base está vacía. Para estrenarla, súbele primero tus datos con «Conectar y subir mis datos» (Inputs → Otros).");
          add({ url, key, name: g("ac_name") }); const x = lista().find((q) => q.id === idDe(url)); if (x && g("ac_name")) { const l2 = lista(); l2.find((q) => q.id === x.id).name = g("ac_name"); wr(KA, l2); }
          wr(KC, { url, key }); location.reload();
        } catch (er) { msg.textContent = "No se pudo: " + er.message; }
      }
    };
  }
  function pill() {
    let p = document.getElementById("acctPill"); if (!p) { p = document.createElement("button"); p.id = "acctPill"; p.onclick = () => abrir(); document.body.appendChild(p); }
    const a = act(); p.textContent = "👤 " + (a ? a.name : "Este dispositivo") + " ▾";
  }
  document.addEventListener("DOMContentLoaded", pill); if (document.readyState !== "loading") pill();
  window.FinAccounts.nombrar = (seed) => { try { const a = act(), n = seed && seed.perfil && seed.perfil.nombre; if (a && n && /^Cuenta \d+$/.test(a.name)) { const l = lista(); l.find((q) => q.id === a.id).name = n; wr(KA, l); pill(); } } catch (e) { /* */ } };
  window.FinAccounts.abrir = abrir; window.FinAccounts.refreshPill = pill;
})();
