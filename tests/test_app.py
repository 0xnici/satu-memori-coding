import copy
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import app


def fresh_store():
    return json.loads((Path(__file__).parent.parent / "data" / "seed.json").read_text())


class MemoryStoreTest(unittest.TestCase):
    def test_seed_has_meko_promoted_counts(self):
        store = fresh_store()
        self.assertEqual(store["meko"]["collective_memory"], 5)
        self.assertEqual(store["meko"]["shared_knowledge"], 5)
        self.assertEqual(store["meko"]["learnings_ready"], 0)
        self.assertEqual(store["meko"]["status"], "promosi_lulus")
        self.assertTrue(store["meko"]["vectorized"])
        self.assertIn("meko_promotion", [e["kind"] for e in store["events"]])

    def test_add_rule_requires_why(self):
        store = fresh_store()
        with self.assertRaises(ValueError):
            app.add_rule(store, "Aturan tanpa alasan", "", "tes", "Owner")

    def test_add_and_context(self):
        store = fresh_store()
        app.add_rule(store, "Tombol utama hijau daun.", "Konsisten.", "tes", "Owner")
        self.assertIn("Tombol utama hijau daun.", app.memory_context(store))

    def test_revise_then_rollback_restores_and_keeps_trail(self):
        store = fresh_store()
        rule = app.add_rule(store, "Versi satu.", "Awal.", "tes", "Owner")
        app.revise_rule(store, rule["id"], "Versi dua.", "Berubah.", "Owner")
        self.assertEqual(app.current_text(rule), "Versi dua.")
        app.rollback_rule(store, rule["id"], "Owner")
        self.assertEqual(app.current_text(rule), "Versi satu.")
        self.assertEqual(rule["current_version"], 3)
        self.assertEqual(rule["versions"][-1]["action"], "rollback")
        kinds = [e["kind"] for e in store["events"]]
        self.assertIn("rule_rollback", kinds)

    def test_rollback_without_previous_version_fails(self):
        store = fresh_store()
        with self.assertRaises(ValueError):
            app.rollback_rule(store, "rule-001", "Owner")

    def test_public_state_shape(self):
        state = app.public_state(fresh_store())
        self.assertEqual(state["stats"]["active_rules"], 4)
        self.assertEqual(state["models"]["agent_a"], "claude-haiku-5-5")
        self.assertEqual(state["models"]["agent_b"], "deepseek-v4.1-flash")

    def test_datapack_seed_is_generic_and_synced(self):
        datapack = json.loads(
            (Path(__file__).parent.parent / "data" / "meko-datapack.json").read_text())
        store = fresh_store()
        # Seed lokal sama persis 4 aturan yang masuk datapack Meko.
        self.assertEqual([e["text"] for e in datapack["entries"]],
                         [app.current_text(r) for r in store["rules"]])
        self.assertEqual(len(datapack["entries"]), 4)
        self.assertEqual(store["meko"]["api_key"], "sudah_dibuat")
        self.assertEqual(store["meko"]["memories"], 4)
        self.assertTrue(datapack["seed_evidence"]["api_key_created"])
        self.assertEqual(datapack["promotion_evidence"]["learnings_promoted"], 4)
        self.assertEqual(datapack["promotion_evidence"]["learnings_queue"], 0)
        self.assertEqual(datapack["promotion_evidence"]["collective_memory"], 5)
        self.assertEqual(datapack["promotion_evidence"]["shared_knowledge"], 5)
        # Aturan boleh menyebut kata secret, nilai kredensial tidak boleh ada.
        blob = json.dumps(datapack)
        for forbidden in ("sk-", "Bearer ", "meko_api_key_value"):
            self.assertNotIn(forbidden, blob)

    def test_mobile_delta_contract(self):
        root = Path(__file__).parent.parent / "static"
        html = (root / "index.html").read_text()
        css = (root / "styles.css").read_text()
        js = (root / "app.js").read_text()
        self.assertIn("CODEX VIEW", html)
        self.assertIn(".codex{gap:28px}", css)
        for label in ("SEED MEMORIES", "COLLECTIVE MEMORY", "SHARED KNOWLEDGE", "VECTORIZED"):
            self.assertIn(label, js)

    def test_showcase_freeze_contract(self):
        root = Path(__file__).parent.parent / "static"
        html = (root / "index.html").read_text()
        js = (root / "app.js").read_text()
        mock = json.loads((root / "mock-adu.json").read_text())
        # Path codex hanya sekali di header stack, tidak dobel CODEX VIEW.
        self.assertEqual(html.count("~/memory/codex"), 0)
        self.assertIn("CODEX VIEW", html)
        self.assertIn('id="crumb">codex', html)
        # Ctrl+K dan Adu Live deterministic mock JSON.
        self.assertIn("ctrlKey", js)
        self.assertIn('fetch("mock-adu.json")', js)
        self.assertNotIn('api("/api/adu"', js)
        self.assertEqual(mock["states"], ["idle", "committed", "retrieved"])
        self.assertTrue(all(mock["run"]["checks"].values()))

    def test_desktop_meko_card_padding_contract(self):
        css = (Path(__file__).parent.parent / "static" / "styles.css").read_text()
        self.assertIn("@media(min-width:981px)", css)
        self.assertIn(".meko-strip{padding:22px 22px 24px}", css)
        self.assertIn(".meko-privacy{margin-top:16px;padding-top:14px}", css)


if __name__ == "__main__":
    unittest.main()
