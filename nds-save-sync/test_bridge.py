"""Tests the Android app's Python side with a scripted stand-in for its screen."""
import json
import sys
from pathlib import Path
from unittest import mock

import nds_sync as n
from test_nds_sync import Base, save

sys.path.insert(0, str(Path(__file__).parent / "android/app/src/main/python"))
import bridge  # noqa: E402


class Screen:
    """Answers are matched to prompts in order; choices are given by text."""

    def __init__(self, storage, answers):
        self.root, self.answers, self.text, self.code = storage, list(answers), "", None

    def log(self, text):
        self.text += text

    def storage(self):
        return str(self.root)

    def ask(self, text, initial, secret):
        a = self.answers.pop(0)
        return initial if a == "" else a

    def choose(self, text, options):
        a = self.answers.pop(0)
        if a is None:
            return -1
        return next(i for i, o in enumerate(options) if a in o)

    def showCode(self, url, code):
        self.code = code

    def readFile(self):
        return self.answers.pop(0)


class BridgeTest(Base):
    def setUp(self):
        super().setUp()
        for name in ("ask", "choose", "yes", "ask_folder", "show_code", "conflict_help"):
            p = mock.patch.object(n, name, getattr(n, name))
            p.start()
            self.addCleanup(p.stop)
        for name in ("stdout", "stderr"):
            p = mock.patch.object(sys, name, getattr(sys, name))
            p.start()
            self.addCleanup(p.stop)

    def act(self, action, *answers):
        ui = Screen(self.tmp, answers)
        bridge.start(ui, str(self.tmp / "app"), "Pixel")
        bridge.run(action)
        self.assertEqual(ui.answers, [], ui.text)
        return ui

    def test_first_run_to_restored_save(self):
        saves = self.tmp / "DraStic" / "backup"
        saves.mkdir(parents=True)
        f = saves / "Mario.dsv"
        f.write_bytes(save("v1") + n.make_footer(512 * 1024))
        key = json.dumps({"installed": {"client_id": "i", "client_secret": "s"}})
        with mock.patch.object(n.time, "sleep"):
            ui = self.act("sign_in", "JSON", key, "")
        self.assertEqual(ui.code, "ABCD")
        self.assertTrue(bridge.signed_in())
        self.act("add", "folder on this", "", "DraStic", "backup", "Use this", ".dsv", "Yes")
        self.assertTrue(bridge.has_targets())
        self.assertIn("uploaded", self.act("sync").text)
        self.assertEqual(self.remote(), save("v1"))
        f.write_bytes(save("v2") + n.make_footer(512 * 1024))
        self.act("sync")
        self.act("earlier", "Mario", "2026-01-01  00:00")  # the first is the current one
        self.assertEqual(self.remote(), save("v2"))
        # conflict, settled from the app
        self.srv.files["f0"]["revs"].append(save("other"))
        f.write_bytes(save("v3") + n.make_footer(512 * 1024))
        ui = self.act("sync", "Google Drive")
        self.assertNotIn("nds_sync.py", ui.text)
        self.assertIn("Done.", ui.text)
        self.assertEqual(n.split_save(f.read_bytes())[0], save("other"))
        self.act("remove", "local")
        self.assertFalse(bridge.has_targets())
        self.assertTrue(f.exists())

    def test_cancel_and_bad_key(self):
        self.assertIn("Cancelled", self.act("add", "Wii U", None).text)
        self.assertIn("not the client JSON", self.act("sign_in", "JSON", "[]").text)
        self.assertFalse(bridge.signed_in())
