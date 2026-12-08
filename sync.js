// Phone + laptop sync through Supabase REST. Fill these two from Project Settings > API (both are public values).
const SB_URL = "https://wcxpzmxmekqgrfefztbd.supabase.co";
const SB_KEY = "sb_publishable_hgTewTxqZQGpgXLoAPkjQg_334dXObk"; // publishable / anon key only, never the secret key

// Merge two copies: deletes win, otherwise the newer edit of each item wins.
function merge(a, b) {
  const gone = { ...a.gone, ...b.gone };
  const list = k => {
    const m = new Map();
    for (const x of [...(a[k] || []), ...(b[k] || [])]) {
      const old = m.get(x.id);
      if (!old || (x.u || 0) > (old.u || 0)) m.set(x.id, x);
    }
    return [...m.values()].filter(x => !gone[x.id]);
  };
  const learn = { ...a.learn }, learnAt = { ...a.learnAt };
  for (const k in b.learn) if (!(k in learn) || (b.learnAt?.[k] || 0) > (learnAt[k] || 0)) {
    learn[k] = b.learn[k];
    learnAt[k] = b.learnAt?.[k] || 0;
  }
  return { leads: list("leads"), tasks: list("tasks"), learn, learnAt, gone };
}

if (typeof module !== "undefined") module.exports = merge;
else if (SB_URL) {
  let session = JSON.parse(localStorage.getItem("myos-session") || "null");
  const call = async (path, opt = {}) => {
    const r = await fetch(SB_URL + path, { ...opt, headers: { apikey: SB_KEY, "Content-Type": "application/json", ...(session && { Authorization: "Bearer " + session.access_token }), ...opt.headers } });
    if (!r.ok) throw Object.assign(new Error(r.statusText), { status: r.status });
    return r.status === 204 || r.status === 201 ? null : r.json();
  };
  const token = async (grant, body) => {
    const s = session; session = null;
    try {
      session = await call("/auth/v1/token?grant_type=" + grant, { method: "POST", body: JSON.stringify(body) });
      localStorage.setItem("myos-session", JSON.stringify(session));
    } catch (e) { session = s; throw e; }
  };
  const status = t => { const el = document.getElementById("sync"); if (el) el.textContent = t; };
  let chain = Promise.resolve(), timer;

  async function run() {
    try {
      if (session.expires_at * 1000 < Date.now() + 60000) await token("refresh_token", { refresh_token: session.refresh_token });
      const rows = await call("/rest/v1/myos?select=data");
      const before = JSON.stringify(db);
      if (rows[0]) Object.assign(db, merge(db, rows[0].data));
      localStorage.setItem(KEY, JSON.stringify(db));
      await call("/rest/v1/myos", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: session.user.id, data: db }) });
      if (JSON.stringify(db) !== before && !document.activeElement?.matches("input,textarea,select")) render();
      status("Synced");
    } catch (e) {
      if (e.status === 400 || e.status === 401) { session = null; localStorage.removeItem("myos-session"); login(); }
      else status("Offline");
    }
  }
  const sync = () => { if (session) chain = chain.then(run); };
  window.onSave = () => { clearTimeout(timer); timer = setTimeout(sync, 800); };

  function login() {
    if (document.getElementById("login")) return;
    document.body.insertAdjacentHTML("beforeend", `<dialog id="login" class="card"><form id="loginform">
      <label>Email<input name="email" type="email" required autocomplete="username"></label>
      <label>Password<input name="password" type="password" required autocomplete="current-password"></label>
      <button class="primary">Log in to sync</button><p id="loginerr" class="late"></p></form></dialog>`);
    const d = document.getElementById("login");
    d.showModal();
    d.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault(); e.stopPropagation();
      try { await token("password", Object.fromEntries(new FormData(e.target))); d.remove(); sync(); }
      catch { document.getElementById("loginerr").textContent = "Login failed. Check email and password."; }
    });
  }

  addEventListener("focus", sync);
  addEventListener("online", sync);
  session ? sync() : login();
}
