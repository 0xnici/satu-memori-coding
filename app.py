#!/usr/bin/env python3
"""Satu Memori Coding: shared memory dashboard for coding agents.

Local-first build for ContextCon. Memory rules are versioned so every
decision can be explained (why, source, owner, time) and rolled back.
Meko is the shared context layer: the datapack seed lives in
data/meko-datapack.json and the live spike counts are recorded in the
store. TurboRouter runs the two-agent proof: Agent A (one model) learns
a decision, Agent B (a different model) obeys it from retrieved memory
only, with no repeated brief.
"""
import json
import os
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STORE_PATH = Path(os.environ.get("SMC_STORE", ROOT / "data" / "memory.json"))
SEED_PATH = ROOT / "data" / "seed.json"
EVIDENCE_PATH = ROOT / "evidence" / "adu-model-live.json"
LOCK = threading.RLock()

AGENT_A_MODEL = os.environ.get("SMC_AGENT_A_MODEL", "claude-haiku-5-5")
AGENT_B_MODEL = os.environ.get("SMC_AGENT_B_MODEL", "deepseek-v4.1-flash")


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def load_store():
    if STORE_PATH.exists():
        return json.loads(STORE_PATH.read_text(encoding="utf-8"))
    seed = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    save_store(seed)
    return seed


def save_store(store):
    STORE_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = STORE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(store, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(STORE_PATH)


def active_rules(store):
    return [r for r in store["rules"] if r["status"] == "active"]


def add_rule(store, text, why, source, owner):
    text, why = text.strip(), why.strip()
    if not text or not why:
        raise ValueError("Aturan dan alasan wajib diisi.")
    if len(text) > 280 or len(why) > 500:
        raise ValueError("Aturan maksimal 280 karakter, alasan 500.")
    rule_id = "rule-%03d" % (len(store["rules"]) + 1)
    rule = {
        "id": rule_id,
        "status": "active",
        "current_version": 1,
        "versions": [{
            "version": 1, "text": text, "why": why,
            "source": source or "Dashboard", "owner": owner or "Owner",
            "created_at": now_iso(), "action": "created",
        }],
    }
    store["rules"].append(rule)
    log_event(store, "rule_created", rule_id, text, owner)
    return rule


def revise_rule(store, rule_id, text, why, owner):
    rule = find_rule(store, rule_id)
    text, why = text.strip(), why.strip()
    if not text or not why:
        raise ValueError("Aturan dan alasan wajib diisi.")
    version = rule["current_version"] + 1
    rule["versions"].append({
        "version": version, "text": text, "why": why,
        "source": "Dashboard", "owner": owner or "Owner",
        "created_at": now_iso(), "action": "revised",
    })
    rule["current_version"] = version
    rule["status"] = "active"
    log_event(store, "rule_revised", rule_id, text, owner)
    return rule


def rollback_rule(store, rule_id, owner):
    """Restore the previous version. The rollback itself is a new version,
    so the trail never loses history."""
    rule = find_rule(store, rule_id)
    if rule["current_version"] < 2:
        raise ValueError("Belum ada versi sebelumnya untuk rollback.")
    prev = rule["versions"][rule["current_version"] - 2]
    version = rule["current_version"] + 1
    rule["versions"].append({
        "version": version, "text": prev["text"],
        "why": "Rollback ke versi %d. Alasan asli: %s" % (prev["version"], prev["why"]),
        "source": "Rollback dashboard", "owner": owner or "Owner",
        "created_at": now_iso(), "action": "rollback",
        "restored_from": prev["version"],
    })
    rule["current_version"] = version
    rule["status"] = "active"
    log_event(store, "rule_rollback", rule_id, prev["text"], owner)
    return rule


def find_rule(store, rule_id):
    for rule in store["rules"]:
        if rule["id"] == rule_id:
            return rule
    raise KeyError("Aturan tidak ditemukan: %s" % rule_id)


def log_event(store, kind, rule_id, detail, owner):
    store["events"].append({
        "at": now_iso(), "kind": kind, "rule_id": rule_id,
        "detail": detail, "owner": owner or "Owner",
    })


def current_text(rule):
    return rule["versions"][rule["current_version"] - 1]["text"]


def memory_context(store):
    lines = ["Aturan tim yang berlaku (dari memori bersama):"]
    for rule in active_rules(store):
        lines.append("- " + current_text(rule))
    return "\n".join(lines)


def ask_model(model, prompt):
    """Call TurboRouter. Two paths, never a key in code:
    1. SMC_TURBO_HELPER: local helper script (Muse connector) that
       attaches the Secure Vault credential itself.
    2. TURBOROUTER_API_KEY env var for a standalone run.
    """
    helper = os.environ.get("SMC_TURBO_HELPER", "")
    if helper and Path(helper).exists():
        proc = subprocess.run(
            [sys.executable, helper, model], input=prompt,
            capture_output=True, text=True, timeout=120)
        if proc.returncode != 0:
            raise RuntimeError("Helper model gagal: %s" % (proc.stdout or proc.stderr)[:300])
        return json.loads(proc.stdout)
    key = os.environ.get("TURBOROUTER_API_KEY", "")
    if not key:
        raise RuntimeError(
            "Model belum tersambung. Set TURBOROUTER_API_KEY atau SMC_TURBO_HELPER.")
    body = json.dumps({
        "model": model, "max_tokens": 300, "temperature": 0.4,
        "messages": [{"role": "user", "content": prompt}],
    }).encode()
    req = urllib.request.Request(
        "https://turborouter.net/v1/chat/completions", data=body,
        headers={"Content-Type": "application/json",
                 "Authorization": "Bearer " + key,
                 "User-Agent": "Mozilla/5.0 OpenAI Python"})
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            data = json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        raise RuntimeError("TurboRouter HTTP %s" % exc.code)
    return {"model": data.get("model", model), "usage": data.get("usage"),
            "text": data["choices"][0]["message"]["content"]}


def run_adu(store):
    """Agent A learns a new decision and stores it. Agent B, a different
    model in a fresh session, receives only retrieved memory plus a task.
    The original brief is never repeated to Agent B."""
    decision = "Panel perbandingan model namanya Adu Model, bukan Model Battle."
    prompt_a = (
        "Kamu Agent A di tim coding. Simpan keputusan ini ke memori bersama "
        "dan konfirmasi dalam satu kalimat pendek: " + decision)
    result_a = ask_model(AGENT_A_MODEL, prompt_a)
    with LOCK:
        existing = [r for r in store["rules"] if current_text(r) == decision]
        if not existing:
            add_rule(store, decision,
                     "Nama panel harus bahasa tim sendiri agar demo gampang dijelaskan.",
                     "Agent A (" + AGENT_A_MODEL + ")", "Agent A")
            save_store(store)
        context = memory_context(store)
    prompt_b = (
        context + "\n\nKamu Agent B, sesi baru, model berbeda. "
        "Tugas: sebut nama panel perbandingan model dalam satu kalimat, "
        "ikuti semua aturan tim di atas.")
    result_b = ask_model(AGENT_B_MODEL, prompt_b)
    evidence = {
        "ran_at": now_iso(),
        "agent_a": {"model": result_a["model"], "usage": result_a.get("usage"),
                    "prompt": prompt_a, "text": result_a["text"]},
        "memory_retrieved": context,
        "agent_b": {"model": result_b["model"], "usage": result_b.get("usage"),
                    "prompt": prompt_b, "text": result_b["text"]},
        "brief_repeated_to_b": False,
        "checks": {
            "b_uses_adumodel_name": "Adu Model" in result_b["text"],
            "b_no_em_dash": "\u2014" not in result_b["text"],
            "different_models": result_a["model"] != result_b["model"],
        },
    }
    EVIDENCE_PATH.parent.mkdir(parents=True, exist_ok=True)
    EVIDENCE_PATH.write_text(json.dumps(evidence, ensure_ascii=False, indent=2),
                             encoding="utf-8")
    with LOCK:
        store["adu_runs"].append({
            "at": evidence["ran_at"], "agent_a_model": result_a["model"],
            "agent_b_model": result_b["model"],
            "agent_a_text": result_a["text"], "agent_b_text": result_b["text"],
            "checks": evidence["checks"],
        })
        log_event(store, "adu_run", None,
                  "Agent A %s belajar, Agent B %s patuh dari memori."
                  % (result_a["model"], result_b["model"]), "Dashboard")
        save_store(store)
    return evidence


def public_state(store):
    rules = []
    for rule in store["rules"]:
        current = rule["versions"][rule["current_version"] - 1]
        rules.append({
            "id": rule["id"], "status": rule["status"],
            "current_version": rule["current_version"],
            "text": current["text"], "why": current["why"],
            "source": current["source"], "owner": current["owner"],
            "updated_at": current["created_at"],
            "can_rollback": rule["current_version"] >= 2,
            "versions": rule["versions"],
        })
    return {
        "meko": store["meko"],
        "rules": rules,
        "events": list(reversed(store["events"]))[:30],
        "adu_runs": list(reversed(store["adu_runs"]))[:5],
        "models": {"agent_a": AGENT_A_MODEL, "agent_b": AGENT_B_MODEL},
        "stats": {
            "active_rules": len(active_rules(store)),
            "decisions": len(store["events"]),
            "rollbacks": sum(1 for e in store["events"] if e["kind"] == "rule_rollback"),
            "adu_runs": len(store["adu_runs"]),
        },
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_json(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length > 20000:
            raise ValueError("Payload terlalu besar.")
        return json.loads(self.rfile.read(length) or b"{}")

    def do_GET(self):
        if self.path == "/api/state":
            with LOCK:
                self.send_json(public_state(load_store()))
            return
        if self.path == "/api/health":
            self.send_json({"ok": True, "service": "satu-memori-coding"})
            return
        name = "index.html" if self.path in ("/", "") else self.path.lstrip("/")
        target = (ROOT / "static" / name).resolve()
        if ROOT.joinpath("static").resolve() not in target.parents or not target.is_file():
            self.send_json({"error": "tidak ditemukan"}, 404)
            return
        types = {".html": "text/html", ".css": "text/css", ".js": "text/javascript",
                 ".json": "application/json"}
        body = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", types.get(target.suffix, "text/plain") + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        try:
            payload = self.read_json()
            with LOCK:
                store = load_store()
                if self.path == "/api/rules":
                    rule = add_rule(store, payload.get("text", ""), payload.get("why", ""),
                                    payload.get("source", "Dashboard"),
                                    payload.get("owner", "Owner"))
                    save_store(store)
                    self.send_json({"ok": True, "rule_id": rule["id"],
                                    "state": public_state(store)}, 201)
                elif self.path == "/api/rules/revise":
                    revise_rule(store, payload["id"], payload.get("text", ""),
                                payload.get("why", ""), payload.get("owner", "Owner"))
                    save_store(store)
                    self.send_json({"ok": True, "state": public_state(store)})
                elif self.path == "/api/rules/rollback":
                    rollback_rule(store, payload["id"], payload.get("owner", "Owner"))
                    save_store(store)
                    self.send_json({"ok": True, "state": public_state(store)})
                elif self.path == "/api/adu":
                    evidence = run_adu(store)
                    self.send_json({"ok": True, "evidence": evidence,
                                    "state": public_state(load_store())})
                else:
                    self.send_json({"error": "endpoint tidak dikenal"}, 404)
        except (ValueError, KeyError) as exc:
            self.send_json({"error": str(exc)}, 400)
        except RuntimeError as exc:
            self.send_json({"error": str(exc)}, 502)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8765"))
    print("Satu Memori Coding di http://127.0.0.1:%d" % port)
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
