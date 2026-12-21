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
    def test_seed_has_meko_spike_counts(self):
        store = fresh_store()
        self.assertEqual(store["meko"]["collective_memory"], 1)
        self.assertEqual(store["meko"]["shared_knowledge"], 1)
        self.assertTrue(store["meko"]["vectorized"])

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

    def test_datapack_seed_is_generic(self):
        datapack = json.loads(
            (Path(__file__).parent.parent / "data" / "meko-datapack.json").read_text())
        blob = json.dumps(datapack).lower()
        for forbidden in ("api_key", "password", "token", "secret"):
            self.assertNotIn(forbidden, blob)


if __name__ == "__main__":
    unittest.main()
