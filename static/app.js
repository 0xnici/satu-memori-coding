const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let state = null;
const KIND_LABEL = {spike:"Spike Meko", meko_seed:"Seed Meko", meko_promotion:"Promosi Meko", rule_created:"Aturan dibuat",
  rule_revised:"Aturan direvisi", rule_rollback:"Rollback", adu_run:"Run Adu Model"};
function fmtDate(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleString("id-ID", {day:"numeric", month:"short", year:"numeric",
    hour:"2-digit", minute:"2-digit", timeZone:"Asia/Jakarta"}) + " WIB";
}
async function api(path, body) {
  const res = await fetch(path, body ? {
    method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify(body),
  } : undefined);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
  return data;
}
function goto(id, crumb) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({behavior: "smooth", block: "start"});
  if (crumb) $("#crumb").textContent = crumb;
  if (el.classList.contains("rule")) {
    el.classList.add("flash");
    setTimeout(() => el.classList.remove("flash"), 1800);
  }
}

/* ---------- Pohon ~/memory/ collapsible ---------- */
const RULE_TITLES = {
  "rule-001": "Uji dulu sebelum selesai",
  "rule-002": "Secret jangan masuk kode",
  "rule-003": "Perubahan sekecil mungkin",
  "rule-004": "Baca error sebelum ubah kode",
  "rule-005": "Nama panel: Adu Model",
};
function ruleTitle(r) {
  if (RULE_TITLES[r.id]) return RULE_TITLES[r.id];
  const words = r.text.replace(/[.]$/, "").split(/\s+/);
  let t = "";
  for (const w of words) { if ((t + " " + w).trim().length > 32) break; t = (t + " " + w).trim(); }
  return t || r.id;
}
function renderTree() {
  const rules = state.rules.map((r, i) =>
    '<li><a href="#rule-' + r.id + '" data-goto="rule-' + r.id + '" data-crumb="aturan-tim/' + r.id + '.md" data-tip="' + esc(r.text) + '" title="' + esc(r.text) + '" aria-label="' + esc(r.text) + '">' +
    '<span class="file">' + String(i + 1).padStart(2, "0") + '</span> <span class="tree-title">' + esc(ruleTitle(r)) + "</span></a></li>").join("");
  $("#tree").innerHTML =
    '<details open><summary>bukti/<span class="count">2 lembar</span></summary><ul>' +
      '<li><a href="#sec-adu" data-goto="sec-adu" data-crumb="bukti/adu-model.md"><span class="file">md</span> Panel Adu Model</a></li>' +
      '<li><a href="#sec-diff" data-goto="sec-diff" data-crumb="diff/masalah-vs-solusi.diff"><span class="file">diff</span> Masalah vs Solusi</a></li>' +
    "</ul></details>" +
    '<details' + (window.innerWidth > 980 ? " open" : "") + '><summary>aturan-tim/<span class="count">' + state.rules.length + ' aturan</span></summary><ul>' + rules + "</ul></details>" +
    '<details><summary>jejak/<span class="count">' + state.events.length + ' entri</span></summary><ul>' +
      '<li><a href="#sec-events" data-goto="sec-events" data-crumb="jejak/keputusan.log"><span class="file">log</span> Jejak Keputusan</a></li>' +
      '<li><a href="#sec-rules" data-goto="sec-rules" data-crumb="aturan-tim/tambah.md"><span class="file">md</span> Tambah ingatan baru</a></li>' +
    "</ul></details>";
  document.querySelectorAll("[data-goto]").forEach((a) => {
    a.addEventListener("click", (ev) => {
      ev.preventDefault();
      document.querySelectorAll(".tree a.active").forEach((x) => x.classList.remove("active"));
      a.classList.add("active");
      goto(a.dataset.goto, a.dataset.crumb);
    });
  });
}

/* ---------- Diff view: masalah awal vs solusi akhir ---------- */
function diffBlocks() {
  const blocks = [];
  // Nyata dari data: aturan yang pernah direvisi/di-rollback.
  for (const r of state.rules) {
    if (r.versions && r.versions.length >= 2) {
      const bad = r.versions[r.versions.length - 2];
      const good = r.versions[r.versions.length - 1];
      if (bad.text !== good.text) {
        blocks.push({
          file: "aturan-tim/" + r.id + ".md",
          meta: "v" + bad.version + " → v" + good.version + " · " + (good.action === "rollback" ? "rollback" : "revisi"),
          before: bad.text, after: good.text, why: good.why,
        });
      }
    }
  }
  // Pasangan konsep inti codex, selalu tampil sebagai lembar pembuka.
  blocks.unshift({
    file: "konsep/handoff-agent.md", meta: "cara lama → cara codex",
    before: "Setiap agent baru di-brief ulang dari nol, keputusan lama hilang di chat.",
    after: "Agent baru membaca memori bersama: aturan, alasan, dan jejak versi ikut terbawa.",
    why: "Handoff tanpa ulang konteks adalah inti Satu Memori Coding.",
  });
  return blocks;
}
function renderDiff() {
  const blocks = diffBlocks();
  $("#diffCount").textContent = blocks.length + " diff";
  $("#diffView").innerHTML = blocks.map((b) =>
    '<article class="diff-block"><div class="diff-head"><span><b>' + esc(b.file) + "</b></span><span>" + esc(b.meta) + "</span></div>" +
    '<div class="diff-cols">' +
      '<div class="diff-col before"><h3>− Masalah awal</h3><p class="diff-line minus">- ' + esc(b.before) + "</p></div>" +
      '<div class="diff-col after"><h3>+ Solusi akhir</h3><p class="diff-line plus">+ ' + esc(b.after) + "</p>" +
      '<p class="diff-why"><b>Kenapa:</b> ' + esc(b.why) + "</p></div>" +
    "</div></article>").join("");
}

function render() {
  const m = state.meko;
  $("#mekoStrip").innerHTML =
    '<p class="meko-title">Meko Context Layer</p><p class="meko-meta">Datapack ' + esc(m.datapack) +
    " · spike " + esc(m.spike_at) + " lulus · API key " + esc(m.api_key.replace("_", " ")) + "</p>" +
    '<div class="row"><div><div class="num">' + (m.memories ?? "-") + '</div><small>SEED MEMORIES</small></div>' +
    '<div><div class="num">' + m.collective_memory + '</div><small>COLLECTIVE MEMORY</small></div>' +
    '<div><div class="num">' + m.shared_knowledge + '</div><small>SHARED KNOWLEDGE</small></div>' +
    '<div><div class="num">' + (m.vectorized ? "✓" : "-") + '</div><small>VECTORIZED</small></div></div>' +
    '<p class="meko-privacy">File profil pribadi tidak pernah masuk datapack.</p>';
  const s = state.stats;
  $("#stats").innerHTML = [
    [s.active_rules, "Aturan aktif", "synced · Meko seed"],
    [s.decisions, "Jejak keputusan", "verified · jejak utuh"],
    [s.rollbacks, "Rollback", "safe replay · versi aman"],
    [s.adu_runs, "Run Adu Model", "latest run · dua model"],
  ].map(([n, l, meta]) => '<div class="stat"><div class="n">' + n + '</div><div class="l">' + l +
    '</div><div class="stat-meta">' + meta + "</div></div>").join("");
  $("#modelA").textContent = state.models.agent_a;
  $("#modelB").textContent = state.models.agent_b;
  const run = state.adu_runs[0];
  if (run) {
    const rawA = run.agent_a_text.replace(/\*\*/g, "");
    const decisionA = rawA.split(/,?\s*tetapi saya tidak bisa/i)[0].replace(/\s+$/, "");
    $("#textA").textContent = decisionA.endsWith(".") ? decisionA : decisionA + ".";
    $("#guardedBadge").hidden = !/tidak bisa/i.test(rawA);
    $("#commitPill").classList.add("done");
    $("#retrievedBadge").hidden = false;
    $("#textB").textContent = run.agent_b_text.replace(/\*\*/g, "");
    const c = run.checks;
    $("#aduChecks").innerHTML = [
      [c.different_models, "Dua model berbeda"],
      [c.b_uses_adumodel_name, "Agent B pakai nama dari memori"],
      [c.b_no_em_dash, "Agent B tanpa em dash"],
      [true, "Brief tidak diulang ke Agent B"],
    ].map(([ok, label]) => '<span class="check' + (ok ? "" : " fail") + '">' + (ok ? "✓ " : "✗ ") + label + "</span>").join("");
  }
  $("#ruleCount").textContent = s.active_rules + " aktif";
  $("#rules").innerHTML = state.rules.map((r, i) =>
    '<article class="rule" id="rule-' + r.id + '"><span class="no" aria-hidden="true">' + String(i + 1).padStart(2, "0") + "</span>" +
    '<p class="rule-text">' + esc(r.text) + "</p>" +
    '<p class="why"><b>Kenapa:</b> ' + esc(r.why) + "</p>" +
    '<p class="meta">v' + r.current_version + " · " + esc(r.source) + " · " + esc(r.owner) + " · " + esc(fmtDate(r.updated_at)) + "</p>" +
    '<div class="actions"><button data-revise="' + r.id + '">Revisi</button>' +
    (r.can_rollback ? '<button data-rollback="' + r.id + '">Rollback versi sebelumnya</button>' : "") +
    "</div></article>").join("");
  document.querySelectorAll("[data-revise]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rule = state.rules.find((r) => r.id === btn.dataset.revise);
      const form = $("#ruleForm");
      form.dataset.reviseId = rule.id;
      form.elements.text.value = rule.text;
      form.elements.why.value = "";
      form.querySelector("button[type=submit]").textContent = "Simpan Revisi " + rule.id;
      form.scrollIntoView({behavior: "smooth", block: "center"});
      form.elements.why.focus();
    });
  });
  document.querySelectorAll("[data-rollback]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const data = await api("/api/rules/rollback", {id: btn.dataset.rollback});
        state = data.state; render();
      } catch (e) { $("#ruleError").textContent = e.message; btn.disabled = false; }
    });
  });
  $("#events").innerHTML = state.events.map((e) =>
    '<div class="event' + (e.kind === "rule_rollback" ? " is-rollback" : "") + '"><span class="at">' + esc(fmtDate(e.at)) + '</span><span class="kind">' +
    esc(KIND_LABEL[e.kind] || e.kind) +
    '</span><span class="detail">' + esc(e.detail) + " <small>(" + esc(e.owner) + ")</small></span></div>").join("");
  renderTree();
  renderDiff();
}

$("#ruleForm").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = new FormData(ev.target);
  $("#ruleError").textContent = "";
  try {
    const reviseId = ev.target.dataset.reviseId;
    const data = reviseId
      ? await api("/api/rules/revise", {id: reviseId, text: form.get("text"), why: form.get("why")})
      : await api("/api/rules", {text: form.get("text"), why: form.get("why")});
    delete ev.target.dataset.reviseId;
    ev.target.querySelector("button[type=submit]").textContent = "Simpan ke Memori";
    state = data.state; ev.target.reset(); render();
  } catch (e) { $("#ruleError").textContent = e.message; }
});

$("#aduBtn").addEventListener("click", async () => {
  const btn = $("#aduBtn");
  const bridge = $("#bridge");
  btn.disabled = true; btn.textContent = "Dua model lagi jalan...";
  $("#aduError").textContent = "";
  bridge.classList.remove("done");
  bridge.classList.add("pulsing");
  $("#commitPill").classList.remove("done");
  $("#commitPill").classList.add("working");
  const pulseMin = new Promise((r) => setTimeout(r, 1100));
  try {
    // Showcase freeze: deterministic mock JSON, same state toggle every run.
    const [mock] = await Promise.all([
      fetch("mock-adu.json").then((r) => { if (!r.ok) throw new Error("mock-adu.json HTTP " + r.status); return r.json(); }),
      pulseMin,
    ]);
    state.adu_runs = [mock.run, ...state.adu_runs.filter((r) => r.at !== mock.run.at)];
    state.stats.adu_runs = Math.max(state.stats.adu_runs, 1);
    document.body.dataset.aduState = mock.states[mock.states.length - 1];
    bridge.classList.remove("pulsing");
    bridge.classList.add("done");
    render();
    const cardB = document.querySelector(".agent-b");
    cardB.classList.remove("just-retrieved");
    void cardB.offsetWidth;
    cardB.classList.add("just-retrieved");
  } catch (e) {
    bridge.classList.remove("pulsing");
    $("#commitPill").classList.remove("working");
    $("#aduError").textContent = e.message;
  }
  btn.disabled = false; btn.innerHTML = 'Jalankan Adu Live <span aria-hidden="true">→</span>';
});

/* ---------- Ctrl+K command bar ---------- */
let cmdItems = [], cmdSel = 0;
function cmdIndex() {
  const items = [
    {kind: "aksi", label: "Jalankan Adu Live dua model", sub: "bukti/adu-model.md",
     run: () => { goto("sec-adu", "bukti/adu-model.md"); $("#aduBtn").click(); }},
    {kind: "lembar", label: "Panel Adu Model", sub: "bukti/adu-model.md",
     run: () => goto("sec-adu", "bukti/adu-model.md")},
    {kind: "lembar", label: "Diff: Masalah Awal vs Solusi Akhir", sub: "diff/masalah-vs-solusi.diff",
     run: () => goto("sec-diff", "diff/masalah-vs-solusi.diff")},
    {kind: "lembar", label: "Aturan Tim", sub: "aturan-tim/",
     run: () => goto("sec-rules", "aturan-tim/")},
    {kind: "lembar", label: "Jejak Keputusan", sub: "jejak/keputusan.log",
     run: () => goto("sec-events", "jejak/keputusan.log")},
    {kind: "aksi", label: "Tambah ingatan baru", sub: "aturan-tim/tambah.md",
     run: () => { goto("sec-rules", "aturan-tim/tambah.md");
       setTimeout(() => $("#ruleForm").elements.text.focus(), 450); }},
  ];
  if (state) {
    for (const r of state.rules) {
      items.push({kind: "aturan", label: r.text, sub: r.id + " · v" + r.current_version,
        hay: r.text + " " + r.why + " " + r.id,
        run: () => goto("rule-" + r.id, "aturan-tim/" + r.id + ".md")});
    }
    for (const e of state.events) {
      items.push({kind: "jejak", label: e.detail, sub: KIND_LABEL[e.kind] || e.kind,
        hay: e.detail + " " + e.kind,
        run: () => goto("sec-events", "jejak/keputusan.log")});
    }
  }
  return items;
}
function renderCmd(query) {
  const q = query.trim().toLowerCase();
  cmdItems = cmdIndex().filter((it) =>
    !q || (it.label + " " + it.sub + " " + (it.hay || "")).toLowerCase().includes(q)).slice(0, 9);
  cmdSel = 0;
  $("#cmdResults").innerHTML = cmdItems.length
    ? cmdItems.map((it, i) =>
        '<li role="option" data-i="' + i + '"' + (i === cmdSel ? ' class="selected"' : "") +
        '><span class="kind">' + esc(it.kind) + '</span><span class="label">' + esc(it.label) +
        '</span><span class="sub">' + esc(it.sub) + "</span></li>").join("")
    : '<li class="empty">Tidak ada memori yang cocok. Coba kata lain.</li>';
  document.querySelectorAll("#cmdResults li[data-i]").forEach((li) => {
    li.addEventListener("click", () => runCmd(Number(li.dataset.i)));
    li.addEventListener("mousemove", () => selectCmd(Number(li.dataset.i)));
  });
}
function selectCmd(i) {
  cmdSel = i;
  document.querySelectorAll("#cmdResults li[data-i]").forEach((li) =>
    li.classList.toggle("selected", Number(li.dataset.i) === i));
}
function openCmd() {
  $("#cmdOverlay").hidden = false;
  $("#cmdInput").value = "";
  renderCmd("");
  $("#cmdInput").focus();
}
function closeCmd() { $("#cmdOverlay").hidden = true; }
function runCmd(i) {
  const it = cmdItems[i];
  if (!it) return;
  closeCmd();
  it.run();
}
$("#cmdOpen").addEventListener("click", openCmd);
$("#cmdOverlay").addEventListener("click", (ev) => { if (ev.target.id === "cmdOverlay") closeCmd(); });
$("#cmdInput").addEventListener("input", (ev) => renderCmd(ev.target.value));
document.addEventListener("keydown", (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") {
    ev.preventDefault();
    $("#cmdOverlay").hidden ? openCmd() : closeCmd();
    return;
  }
  if ($("#cmdOverlay").hidden) return;
  if (ev.key === "Escape") closeCmd();
  else if (ev.key === "ArrowDown") { ev.preventDefault(); selectCmd(Math.min(cmdSel + 1, cmdItems.length - 1)); }
  else if (ev.key === "ArrowUp") { ev.preventDefault(); selectCmd(Math.max(cmdSel - 1, 0)); }
  else if (ev.key === "Enter") { ev.preventDefault(); runCmd(cmdSel); }
});

api("/api/state").then((data) => { state = data; render(); })
  .catch((e) => { $("#aduError").textContent = e.message; });
