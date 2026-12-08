// ponytail: data lives in this device's localStorage; swap load/save for Supabase to sync phone + laptop
const KEY = "myos";
const db = Object.assign({ leads: [], tasks: [], learn: {} }, JSON.parse(localStorage.getItem(KEY) || "{}"));
const save = () => { localStorage.setItem(KEY, JSON.stringify(db)); window.onSave?.(); };
db.gone ||= {}; db.learnAt ||= {};

const STAGES = ["New", "Called", "Meeting fixed", "Meeting done", "Won", "Lost"];
const TRACKS = {
  "Public speaking": ["Record a 2-minute talk on one topic. Watch it once.", "Repeat it, replacing every filler word with a pause.", "Open with a question or a story, not 'Today I will talk about'.", "Practise eye contact: one full sentence per point in the room.", "Explain one tax rule to a non-finance person in 90 seconds.", "Give the same talk standing, with hand gestures.", "Record again and compare with day 1."],
  "Communication": ["In one call, let the other person finish before you reply.", "Summarise what a client said before giving your answer.", "Rewrite one long message into 3 short lines.", "Ask 3 open questions in a meeting.", "Send a follow-up with decision, owner and date.", "Say one 'no' politely, with an alternative.", "Note one conversation that went badly and what you would change."],
  "Finance knowledge": ["Read a listed company's P&L: revenue, margin, profit.", "Read its balance sheet: debt vs equity.", "Read its cash flow: does profit turn into cash?", "Work out ROE and ROCE for it.", "Read one recent CBDT or GST circular and write 3 lines.", "Understand working capital days for one business.", "Write a one-page summary of the week."],
  "Video making": ["List 10 questions clients often ask you.", "Pick one and write a 60-second script: hook, answer, close.", "Set up phone, window light and a quiet room.", "Shoot 3 takes. Do not delete any yet.", "Edit the best take and add captions.", "Check it for ICAI guidelines: educational, no solicitation.", "Post it or save it, and write next week's topic."]
};

// rows copied from Excel / Google Sheets (tab separated), first row = headings
const COLS = { name: /name|company|business|firm|client/i, phone: /phone|mobile|contact\s*(no|num)|number|whatsapp/i, industry: /industry|sector|category|nature/i, service: /service|requirement/i, source: /source|website|link|url/i, email: /mail/i, notes: /note|address|remark/i, stage: /stage|status/i, next: /follow/i };
function parseRows(text) {
  const rows = text.split(/\r?\n/).filter(r => r.trim()).map(r => r.split("\t").map(c => c.trim()));
  const head = rows.shift() || [], at = {};
  for (const k in COLS) at[k] = head.findIndex((h, i) => COLS[k].test(h) && !Object.values(at).includes(i));
  if (at.name < 0) return null;
  return rows.map(r => Object.fromEntries(Object.keys(COLS).map(k => [k, r[at[k]] || ""]))).filter(l => l.name);
}
let industry = "";
const ind = l => l.industry?.trim() || "Not set";

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const iso = (d = new Date()) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const nice = d => d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "no date";
const due = d => d && d.slice(0, 10) <= iso();
const when = d => `<span class="${d && d.slice(0, 10) < iso() ? "late" : ""}">${nice(d)}</span>`;
const empty = t => `<div class="card"><small>${t}</small></div>`;
const open = l => !["Won", "Lost"].includes(l.stage);
const byDate = k => (a, b) => (a[k] || "9999").localeCompare(b[k] || "9999");

const taskCard = t => `<div class="card row">
 <input type="checkbox" data-done="${t.id}" ${t.done ? "checked" : ""} aria-label="Done: ${esc(t.title)}">
 <div class="grow ${t.done ? "done" : ""}">${esc(t.title)}<br><small>${esc(t.forWhom)} · due ${when(t.due)}</small></div>
 <button data-del="tasks:${t.id}" aria-label="Delete">✕</button></div>`;

const leadCard = l => `<div class="card lead">
 <div class="row"><div class="grow"><b>${esc(l.name)}</b><br><small>${esc(ind(l))} · ${esc(l.phone)} · ${esc(l.service)} · next ${when(l.next)}</small>${l.email || l.notes ? `<br><small>${esc([l.email, l.notes].filter(Boolean).join(" · "))}</small>` : ""}</div>
  <a class="btn" href="tel:${esc(l.phone)}">Call</a>
  <a class="btn" target="_blank" rel="noopener" href="https://wa.me/${l.phone.replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}">WhatsApp</a></div>
 <details data-id="${l.id}"><summary>${esc(l.stage)} · update</summary>
  <form data-update="${l.id}">
   <label>Stage<select name="stage">${STAGES.map(s => `<option ${s === l.stage ? "selected" : ""}>${s}</option>`).join("")}</select></label>
   <label>Next follow-up / meeting date<input type="date" name="next" value="${esc(l.next)}"></label>
   <label>Industry<input name="industry" value="${esc(l.industry)}" list="inds"></label>
   <label>Call or meeting outcome<textarea name="note" rows="2"></textarea></label>
   <div class="row"><button class="primary">Save</button><button type="button" data-del="leads:${l.id}">Delete lead</button></div>
  </form>
  ${l.log.map(n => `<p><small>${nice(n.at)} · ${esc(n.stage)}</small><br>${esc(n.note)}</p>`).join("")}
 </details></div>`;

function week() {
  const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return [...Array(7)].map((_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return iso(x); });
}
const todayIndex = () => (new Date().getDay() + 6) % 7;
const learnCard = (track, day, date, text) => {
  const k = date + "|" + track;
  return `<label class="card row"><input type="checkbox" data-learn="${k}" ${db.learn[k] ? "checked" : ""}>
   <span class="grow ${db.learn[k] ? "done" : ""}"><small>${day}</small><br>${text}</span></label>`;
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
let day = todayIndex();
const bar = (n, of) => `<div class="bar"><i style="width:${n / of * 100}%"></i></div>`;
// days in a row with at least one practice ticked; today not yet done does not break it
function streak() {
  const has = d => Object.keys(db.learn).some(k => db.learn[k] && k.startsWith(iso(d)));
  const d = new Date(); let n = 0;
  if (!has(d)) d.setDate(d.getDate() - 1);
  while (has(d)) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

const views = {
  today() {
    const tasks = db.tasks.filter(t => !t.done && (!t.due || due(t.due))).sort(byDate("due"));
    const leads = db.leads.filter(l => open(l) && due(l.next)).sort(byDate("next"));
    const i = todayIndex();
    const h = new Date().getHours(), p = tasks.length + leads.length;
    return `<section class="hero"><small>${new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</small>
      <h1>Good ${h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}</h1>
      <p>${p ? p + " item" + (p > 1 ? "s need" : " needs") + " your attention today." : "Nothing pending today."} 🔥 ${streak()} day streak</p></section>
     <div class="stats">
      <div class="card"><b>${db.tasks.filter(t => !t.done).length}</b>tasks pending</div>
      <div class="card"><b>${leads.length}</b>follow-ups due</div>
      <div class="card"><b>${db.leads.filter(l => l.stage === "Meeting fixed").length}</b>meetings fixed</div>
      <div class="card"><b>${db.leads.filter(l => l.stage === "Won").length}</b>won</div></div>
     <h2>Work due today or overdue</h2>${tasks.map(taskCard).join("") || empty("Nothing due. Add work in the Work tab.")}
     <h2>Leads to follow up</h2>${leads.map(leadCard).join("") || empty("No follow-ups due.")}
     <h2>Today's practice</h2>${Object.entries(TRACKS).map(([n, l]) => learnCard(n, n, week()[i], l[i])).join("")}`;
  },
  leads() {
    const names = [...new Set(db.leads.map(ind))].sort();
    if (!names.includes(industry)) industry = "";
    return `<input id="search" type="search" placeholder="Search name, mobile or service" aria-label="Search leads">
     <details class="card" data-id="new" ${db.leads.length ? "" : "open"}><summary>+ Add lead</summary>
     <form data-add="leads">
      <label>Name<input name="name" required></label>
      <label>Mobile<input name="phone" type="tel" required pattern="[0-9+ ]{10,15}"></label>
      <label>Industry<input name="industry" list="inds"></label>
      <label>Service<input name="service"></label>
      <label>Source<input name="source" placeholder="Referral, walk-in…"></label>
      <label>First follow-up<input name="next" type="date" value="${iso()}"></label>
      <button class="primary">Add lead</button></form></details>
     <details class="card" data-id="paste"><summary>+ Paste a list from Excel</summary>
      <label>Select the rows in Excel with the heading row (Name, Mobile, Industry…), copy, and paste here
      <textarea id="paste" rows="5"></textarea></label><button class="primary" id="import-leads">Add these leads</button></details>
     <datalist id="inds">${names.map(n => `<option value="${esc(n)}">`).join("")}</datalist>
     <div class="row">${["", ...names].map(n => `<button data-ind="${esc(n)}" class="${n === industry ? "primary" : ""}">${esc(n || "All")} (${db.leads.filter(l => !n || ind(l) === n).length})</button>`).join("")}</div>` +
      STAGES.map(s => {
        const l = db.leads.filter(x => x.stage === s && (!industry || ind(x) === industry)).sort(byDate("next"));
        return l.length ? `<h2>${s} (${l.length})</h2>${l.map(leadCard).join("")}` : "";
      }).join("");
  },
  work() {
    const t = [...db.tasks].sort(byDate("due"));
    return `<form class="card" data-add="tasks">
      <label>Work<input name="title" required></label>
      <label>For whom<input name="forWhom"></label>
      <label>Deliver by<input name="due" type="date" required></label>
      <button class="primary">Add</button></form>
     <h2>Pending</h2>${t.filter(x => !x.done).map(taskCard).join("") || empty("All clear.")}
     <h2>Done</h2>${t.filter(x => x.done).map(taskCard).join("") || empty("Nothing yet.")}
     <h2>Backup</h2><div class="card row"><button id="export">Download backup</button><label>Restore<input type="file" id="import" accept=".json"></label></div>`;
  },
  learn() {
    const w = week(), names = Object.keys(TRACKS);
    const count = d => names.filter(n => db.learn[d + "|" + n]).length;
    const done = w.reduce((t, d) => t + count(d), 0);
    return `<div class="card"><b>This week: ${done} / 28</b>${bar(done, 28)}<small>🔥 ${streak()} day streak</small></div>
     <div class="days">${w.map((d, i) => `<button data-day="${i}" aria-pressed="${i === day}" class="${i === todayIndex() ? "now" : ""}">${DAYS[i]}<b>${new Date(d).getDate()}</b><small>${count(d) === 4 ? "✓" : count(d) + "/4"}</small></button>`).join("")}</div>
     <h2>${DAYS[day]}, ${nice(w[day])}${day === todayIndex() ? " · today" : ""}</h2>` +
      names.map(n => learnCard(n, n, w[day], TRACKS[n][day])).join("");
  }
};

function render() {
  const page = views[location.hash.slice(1)] ? location.hash.slice(1) : "today";
  const opened = [...document.querySelectorAll("details[open]")].map(d => d.dataset.id);
  $("#view").innerHTML = views[page]();
  opened.forEach(id => { const d = $(`details[data-id="${id}"]`); if (d) d.open = true; });
  document.querySelectorAll("nav a").forEach(a => a.toggleAttribute("aria-current", a.hash === "#" + page));
}
const commit = () => { save(); render(); };

addEventListener("submit", e => {
  e.preventDefault();
  const f = e.target, data = Object.fromEntries(new FormData(f));
  if (f.dataset.add) {
    const item = { id: crypto.randomUUID(), u: Date.now(), ...data };
    if (f.dataset.add === "leads") Object.assign(item, { stage: "New", log: [] });
    db[f.dataset.add].push(item);
    f.reset();
  } else {
    const l = db.leads.find(x => x.id === f.dataset.update);
    if (data.note.trim() || data.stage !== l.stage) l.log.unshift({ at: iso(), stage: data.stage, note: data.note.trim() });
    Object.assign(l, { stage: data.stage, next: data.next, industry: data.industry, u: Date.now() });
  }
  commit();
});

addEventListener("change", e => {
  const d = e.target.dataset;
  if (d.done) { Object.assign(db.tasks.find(t => t.id === d.done), { done: e.target.checked, u: Date.now() }); commit(); }
  if (d.learn) { db.learn[d.learn] = e.target.checked; db.learnAt[d.learn] = Date.now(); commit(); }
  if (e.target.id === "import") e.target.files[0].text().then(s => {
    const b = JSON.parse(s);
    if (!Array.isArray(b.leads) || !Array.isArray(b.tasks)) throw 0;
    if (confirm("Replace all current data with this backup?")) { Object.assign(db, b); commit(); }
  }).catch(() => alert("That file is not a My OS backup."));
});

addEventListener("input", e => {
  if (e.target.id !== "search") return;
  const q = e.target.value.toLowerCase();
  document.querySelectorAll(".lead").forEach(c => c.hidden = !c.querySelector(".row").textContent.toLowerCase().includes(q));
});

addEventListener("click", e => {
  const chip = e.target.closest("[data-day]");
  if (chip) { day = +chip.dataset.day; render(); }
  if ("ind" in e.target.dataset) { industry = e.target.dataset.ind; render(); }
  if (e.target.id === "import-leads") {
    const rows = parseRows($("#paste").value);
    if (!rows) return alert("The first pasted row must be headings, including a Name or Company column.");
    const key = l => (l.name + "|" + l.phone).toLowerCase(), have = new Set(db.leads.map(key));
    const fresh = rows.filter(l => !have.has(key(l)) && have.add(key(l)));
    db.leads.push(...fresh.map(l => ({ ...l, id: crypto.randomUUID(), u: Date.now(), stage: STAGES.includes(l.stage) ? l.stage : "New", log: [] })));
    $("#paste").value = "";
    commit();
    alert(fresh.length + " leads added, " + (rows.length - fresh.length) + " duplicates skipped.");
  }
  const del = e.target.dataset.del;
  if (del && confirm("Delete this permanently?")) {
    const [list, id] = del.split(":");
    db[list] = db[list].filter(x => x.id !== id);
    db.gone[id] = Date.now();
    commit();
  }
  if (e.target.id === "export") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: "application/json" }));
    a.download = "myos-backup-" + iso() + ".json";
    a.click();
  }
});

addEventListener("hashchange", render);
render();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
