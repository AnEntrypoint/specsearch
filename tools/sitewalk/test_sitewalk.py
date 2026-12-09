import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "ladybird"))

import pipeline  # noqa: E402
import sitelib  # noqa: E402
import store  # noqa: E402


def profile_for_test():
    return sitelib.load_profile("takealot")


class ProfileTests(unittest.TestCase):
    def test_takealot_profile_loads_with_defaults(self):
        profile = profile_for_test()
        self.assertEqual(profile["site"], "takealot")
        self.assertTrue(profile["pages"][0].endswith("/deals"))
        self.assertEqual(profile["ready_timeout"], 90)

    def test_missing_keys_are_reported(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(HERE, "profiles", "broken_test_profile.json")
            with open(path, "w") as f:
                json.dump({"site": "x"}, f)
            try:
                with self.assertRaises(ValueError) as ctx:
                    sitelib.load_profile("broken_test_profile")
                self.assertIn("base_url", str(ctx.exception))
            finally:
                os.remove(path)

    def test_collect_script_uses_profile_selectors(self):
        script = sitelib.collect_js(profile_for_test())
        self.assertIn('a[href*=\\"PLID\\"]', script.replace("'", '"'))


class ParseTests(unittest.TestCase):
    def test_slug_title_and_price_from_card(self):
        profile = profile_for_test()
        item = {"href": "/savanna-dry-cider-24-x-330ml/PLID41405478?offer_pref=lowest_priced",
                "text": "7\nSavanna - Dry Cider - 24 x 330ml\nR 439"}
        record = sitelib.parse_card(profile, item)
        self.assertEqual(record["id"], "41405478")
        self.assertEqual(record["title"], "Savanna dry cider 24 x 330ml")
        self.assertEqual(record["price"], "R 439")
        self.assertEqual(record["path"], "/savanna-dry-cider-24-x-330ml/PLID41405478")
        self.assertEqual(record["url"], "https://www.takealot.com/savanna-dry-cider-24-x-330ml/PLID41405478")

    def test_card_line_mode_skips_quantity_badges(self):
        profile = dict(profile_for_test(), title_mode="card_line")
        item = {"href": "/x-y/PLID1?a=b", "text": "7\nReal Product Name\nR 99"}
        self.assertEqual(sitelib.parse_card(profile, item)["title"], "Real Product Name")

    def test_card_without_id_is_ignored(self):
        self.assertIsNone(sitelib.parse_card(profile_for_test(), {"href": "/deals", "text": "x"}))

    def test_robots_rules(self):
        profile = profile_for_test()
        self.assertTrue(sitelib.is_allowed(profile, "https://www.takealot.com/deals"))
        self.assertFalse(sitelib.is_allowed(profile, "https://www.takealot.com/cart/x"))
        self.assertFalse(sitelib.is_allowed(profile, "https://www.takealot.com/deals?sort=Price"))

    def test_item_id_and_summary(self):
        profile = profile_for_test()
        record = {"id": "41405478", "title": "Savanna dry cider", "price": "R 439", "path": "/s/PLID41405478"}
        item = sitelib.item_for(profile, record)
        self.assertEqual(item["id"], "takealot-41405478")
        self.assertEqual(item["summary"], "Savanna dry cider for R 439 on Takealot.")


class StoreAndPipelineTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.saved_root = store.STORE_ROOT
        store.STORE_ROOT = self.tmp.name

    def tearDown(self):
        store.STORE_ROOT = self.saved_root
        self.tmp.cleanup()

    def test_store_deduplicates_across_runs(self):
        first = [{"site": "takealot", "id": "1", "title": "A"}, {"site": "takealot", "id": "2", "title": "B"}]
        self.assertEqual(store.add_records("takealot", first), (2, 2))
        self.assertEqual(store.add_records("takealot", first[:1] + [{"site": "takealot", "id": "3", "title": "C"}]), (1, 3))
        self.assertEqual(sorted(store.read_records("takealot")), ["1", "2", "3"])

    def test_batches_merge_and_report_missing(self):
        profile = profile_for_test()
        records = [{"site": "takealot", "id": str(n), "title": "P%d" % n, "price": None, "path": "/p%d/PLID%d" % (n, n)} for n in range(1, 4)]
        store.add_records("takealot", records)
        pipeline.cmd_items(profile)
        names, base = pipeline.cmd_batches(profile, "t1", 2)
        self.assertEqual(names, ["batch-01.ndjson", "batch-02.ndjson"])
        out = os.path.join(base, "out", "batch-01.ndjson")
        pipeline.write_ndjson(out, [{"id": "takealot-1", "scenarios": ["p one"], "aliases": ["one"]}])
        count, missing = pipeline.cmd_merge(profile, "t1")
        self.assertEqual(count, 1)
        self.assertEqual(missing, ["takealot-2", "takealot-3"])
        prepared = pipeline.read_ndjson(pipeline.prepared_path("takealot"))
        self.assertEqual(prepared[0]["aliases"], ["one"])
        self.assertEqual(prepared[0]["scenarios"], ["p one"])
        self.assertEqual(prepared[0]["title"], "P1")


if __name__ == "__main__":
    unittest.main()
