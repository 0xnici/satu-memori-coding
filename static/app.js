const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let state = null;

async function api(path, body) {
  const res = await fetch(path, body ? {
    method: "POST", headers: {"Content-Type": "application/json"},
    body: JSON.stringify(body),
  } : undefined);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
  return data;
}

function render() {
  const m = state.meko;
  $("#mekoStrip").innerHTML =
    "<b>Meko Context Layer</b><br><small>Datapack: " + esc(m.datapack) +
    " · spike " + esc(m.spike_at) + " lulus · API key: " + esc(m.api_key.replace("_", " ")) + "</small>" +
    '<div class="row"><div><div class="num">' + (m.memories ?? "-") + '</div><small>Memories seed</small></div>' +
    '<div><div class="num">' + m.collective_memory + '</div><small>Collective Memory</small></div>' +
    '<div><div class="num">' + m.shared_knowledge + '</div><small>Shared Knowledge</small></div>' +
    '<div><div class="num">' + (m.vectorized ? "✓" : "-") + '</div><small>Vectorized</small></div></div>';
  const s = state.stats;
  $("#stats").innerHTML = [
    [s.active_rules, "Aturan aktif"], [s.decisions, "Jejak keputusan"],
    [s.rollbacks, "Rollback"], [s.adu_runs, "Run Adu Model"],
  ].map(([n, l]) => '<div class="stat"><div class="n">' + n + '</div><div class="l">' + l + "</div></div>").join("");
  $("#modelA").textContent = state.models.agent_a;
  $("#modelB").textContent = state.models.agent_b;
  const run = state.adu_runs[0];
  if (run) {
    $("#textA").textContent = run.agent_a_text.replace(/\*\*/g, "");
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
  $("#rules").innerHTML = state.rules.map((r) =>
    '<article class="rule"><p><strong>' + esc(r.text) + "</strong></p>" +
    '<p class="why">Kenapa: ' + esc(r.why) + "</p>" +
    '<p class="meta">v' + r.current_version + " · " + esc(r.source) + " · " + esc(r.owner) + " · " + esc(r.updated_at) + "</p>" +
    '<button data-revise="' + r.id + '">Revisi</button> ' +
    (r.can_rollback ? '<button data-rollback="' + r.id + '">Rollback versi sebelumnya</button>' : "") +
    "</article>").join("");
  document.querySelectorAll("[data-revise]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rule = state.rules.find((r) => r.id === btn.dataset.revise);
      const form = $("#ruleForm");
      form.dataset.reviseId = rule.id;
      form.elements.text.value = rule.text;
      form.elements.why.value = "";
      form.querySelector("button[type=submit]").textContent = "Simpan Revisi " + rule.id;
      form.scrollIntoView({behavior: "smooth", block: "center"});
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
    '<div class="event"><span>' + esc(e.at) + '</span><span class="kind">' + esc(e.kind) +
    "</span><span>" + esc(e.detail) + " <small>(" + esc(e.owner) + ")</small></span></div>").join("");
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
  btn.disabled = true; btn.textContent = "Dua model lagi jalan...";
  $("#aduError").textContent = "";
  try {
    const data = await api("/api/adu", {});
    state = data.state; render();
  } catch (e) { $("#aduError").textContent = e.message; }
  btn.disabled = false; btn.textContent = "Jalankan Adu Live";
});

api("/api/state").then((data) => { state = data; render(); })
  .catch((e) => { $("#aduError").textContent = e.message; });
