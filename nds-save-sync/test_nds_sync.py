"""Tests against stand-in Google Drive, Wii U (FTP) and Xbox servers.

Run: python3 -m unittest    (the Wii U tests need: pip install pyftpdlib)
"""
import contextlib
import email
import io
import json
import os
import shutil
import ssl
import subprocess
import tempfile
import threading
import unittest
from base64 import b64encode
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock
from urllib.parse import parse_qs, urlsplit

import nds_sync as n

try:
    from pyftpdlib.authorizers import DummyAuthorizer
    from pyftpdlib.handlers import FTPHandler
    from pyftpdlib.servers import ThreadedFTPServer
except ImportError:
    ThreadedFTPServer = None

KB = 1024


def save(tag, size=512 * KB):
    return (tag.encode() * 40).ljust(size, b"\xff")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def reply(self, code, data):
        if not isinstance(data, bytes):
            data = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def go(self):
        u = urlsplit(self.path)
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        self.handle_call(self.command, u.path, {k: v[0] for k, v in parse_qs(u.query).items()}, body)

    do_GET = do_POST = do_PATCH = go


def multipart(ctype, body):
    return email.message_from_bytes(b"Content-Type: " + ctype.encode() + b"\r\n\r\n" + body
                                    ).get_payload()


class FakeDrive(Handler):
    def handle_call(self, method, path, q, body):
        s = self.server
        if path == "/device/code":
            return self.reply(200, {"device_code": "d", "user_code": "ABCD", "interval": 0,
                                    "verification_url": "https://google.com/device"})
        if path == "/token":
            if b"device_code" in body:
                s.polls += 1
                if s.polls < 3:
                    return self.reply(428, {"error": "authorization_pending"})
                return self.reply(200, {"access_token": "a", "refresh_token": "r"})
            return self.reply(200, {"access_token": "a", "expires_in": 3600})
        if self.headers.get("Authorization") != "Bearer a":
            return self.reply(401, {"error": {"message": "no"}})
        parts = path.strip("/").split("/")
        if path == "/drive/v3/files" and method == "GET":
            if "folder" in q["q"]:
                return self.reply(200, {"files": [{"id": "F"}] if s.folder else []})
            return self.reply(200, {"files": [self.meta(i) for i in s.files]})
        if path == "/drive/v3/files":
            s.folder = True
            return self.reply(200, {"id": "F"})
        if parts[0] == "upload":
            meta, media = multipart(self.headers["Content-Type"], body)
            meta = json.loads(meta.get_payload())
            fid = parts[4] if len(parts) > 4 else "f%d" % len(s.files)
            f = s.files.setdefault(fid, {"revs": []})
            f.update(meta)
            f["revs"].append(media.get_payload(decode=True))
            return self.reply(200, self.meta(fid))
        fid = parts[3]
        revs = s.files[fid]["revs"]
        if parts[4:] == ["revisions"]:
            return self.reply(200, {"revisions": [
                {"id": str(i), "modifiedTime": "2026-01-01T00:00:00Z", "md5Checksum": n.md5(r)}
                for i, r in enumerate(revs)]})
        if parts[4:]:
            return self.reply(200, revs[int(parts[5])])
        self.reply(200, revs[-1] if q.get("alt") == "media" else self.meta(fid))

    def meta(self, fid):
        f = self.server.files[fid]
        return {"id": fid, "name": f["name"], "md5Checksum": n.md5(f["revs"][-1]),
                "modifiedTime": "2026-01-01T00:00:00Z", "appProperties": f["appProperties"]}


class FakeXbox(Handler):
    def handle_call(self, method, path, q, body):
        s = self.server
        s.logins.append(self.headers.get("Authorization"))
        if self.headers.get("Authorization") != "Basic " + b64encode(b"auto-me:pw").decode():
            return self.reply(401, b"")
        if path.endswith("/packages"):
            return self.reply(200, {"InstalledPackages": [
                {"Name": "RetroArch", "PackageFullName": "1e4cf179.RetroArch_1_x64__q"}]})
        if path.endswith("/processes"):
            return self.reply(200, {"Processes": [{"ImageName": p} for p in s.procs]})
        assert q["knownfolderid"] == "LocalAppData" and q["path"] == "\\LocalState\\saves"
        assert q["packagefullname"] == "1e4cf179.RetroArch_1_x64__q"
        if path.endswith("/files"):
            return self.reply(200, {"Items": [{"Name": k, "Type": 32, "FileSize": len(v)}
                                              for k, v in s.files.items()]})
        if method == "POST":
            part, = multipart(self.headers["Content-Type"], body)
            s.files[part.get_filename()] = part.get_payload(decode=True)
            return self.reply(200, b"")
        if q["filename"] not in s.files:
            return self.reply(404, b"")
        self.reply(200, s.files[q["filename"]])


def serve(handler, tls=None, **attrs):
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    for k, v in attrs.items():
        setattr(srv, k, v)
    if tls:
        srv.socket = tls.wrap_socket(srv.socket, server_side=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        self.srv = serve(FakeDrive, files={}, folder=False, polls=0)
        self.addCleanup(self.srv.server_close)
        self.addCleanup(self.srv.shutdown)
        url = "http://127.0.0.1:%d" % self.srv.server_port
        for p in (mock.patch.object(n.Drive, "API", url), mock.patch.object(n.Drive, "AUTH", url),
                  mock.patch.object(n, "running_programs", lambda: self.programs)):
            p.start()
            self.addCleanup(p.stop)
        self.programs = ["bash"]
        self.client = {"id": "i", "secret": "s"}

    def device(self, name, targets):
        """Switch to being another device, with its own state directory."""
        n.HOME = self.tmp / ("home-" + name)
        n.write_json(n.HOME / "token.json", {"refresh_token": "r"}, private=True)
        cfg = {"client": self.client, "device": name, "targets": targets}
        n.write_json(n.HOME / "config.json", cfg)
        return cfg

    def folder(self, name, ext="sav", **kw):
        d = self.tmp / name
        d.mkdir(exist_ok=True)
        kw.setdefault("nds_only", True)
        self.device(name, {name: dict(type="folder", path=str(d), ext=ext, **kw)})
        return d

    def cli(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = n.main(list(args))
        return code, out.getvalue()

    def sync(self, expect=0, *args):
        code, out = self.cli("sync", *args)
        self.assertEqual(code, expect, out)
        return out

    def remote(self, i=0):
        return self.srv.files["f%d" % i]["revs"][-1]


class FormatTest(unittest.TestCase):
    def test_footer_layout(self):
        f = n.make_footer(512 * KB)
        self.assertEqual(len(f), 122)
        self.assertEqual(n.split_save(save("a") + f), (save("a"), f))

    def test_rejects_non_saves(self):
        for raw in (b"", b"x" * 1000, save("a")[:-1]):
            with self.assertRaises(n.SyncError):
                n.split_save(raw)

    def test_fit_never_drops_data(self):
        self.assertEqual(n.fit(save("a"), 8 * KB), save("a", 8 * KB))
        self.assertEqual(n.fit(save("a", 8 * KB), 512 * KB), save("a"))
        with self.assertRaises(n.SyncError):
            n.fit(b"z" * 512 * KB, 8 * KB)


class FolderTest(Base):
    def test_login(self):
        self.device("pc", {})
        (n.HOME / "token.json").unlink()
        with mock.patch.object(n.time, "sleep"):
            code, out = self.cli("login")
        self.assertEqual(code, 0, out)
        self.assertIn("ABCD", out)
        self.assertEqual((n.HOME / "token.json").stat().st_mode & 0o777, 0o600)

    def test_round_trip_between_formats(self):
        pc = self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("v1"))
        self.sync()
        self.assertEqual(self.remote(), save("v1"))
        rg = self.folder("rg", "dsv")
        self.sync()
        self.assertEqual((rg / "Mario.dsv").read_bytes(), save("v1") + n.make_footer(512 * KB))
        (rg / "Mario.dsv").write_bytes(save("v2") + n.make_footer(512 * KB))
        self.sync()
        self.folder("pc")
        self.assertIn("saved on rg", self.sync())
        self.assertEqual((pc / "Mario.sav").read_bytes(), save("v2"))
        self.assertEqual(len(list((n.HOME / "backups").rglob("*.bak"))), 1)
        self.sync()
        self.assertEqual(len(self.srv.files["f0"]["revs"]), 2)  # no ping-pong

    def conflict(self):
        pc = self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("v1"))
        self.sync()
        rg = self.folder("rg")
        self.sync()
        (rg / "Mario.sav").write_bytes(save("rg2"))
        self.sync()
        self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("pc2"))
        self.assertIn("CONFLICT", self.sync(1))
        self.assertEqual((pc / "Mario.sav").read_bytes(), save("pc2"))
        self.assertEqual(self.remote(), save("rg2"))
        return pc

    def test_conflict_keep_drive(self):
        pc = self.conflict()
        self.assertEqual(self.cli("resolve", "Mario", "--keep", "drive", "--target", "pc")[0], 0)
        self.assertEqual((pc / "Mario.sav").read_bytes(), save("rg2"))
        self.assertEqual(next((n.HOME / "backups").rglob("*.bak")).read_bytes(), save("pc2"))
        self.sync()

    def test_conflict_keep_device(self):
        self.conflict()
        self.assertEqual(self.cli("resolve", "mario", "--keep", "device", "--target", "pc")[0], 0)
        self.assertEqual(self.remote(), save("pc2"))
        self.assertEqual(self.cli("restore", "Mario", "1")[0], 0)
        self.assertEqual(self.remote(), save("rg2"))

    def test_old_copy_is_behind_not_a_conflict(self):
        pc = self.folder("pc")
        for v in ("v1", "v2"):
            (pc / "Mario.sav").write_bytes(save(v))
            self.sync()
        rg = self.folder("rg")
        (rg / "Mario.sav").write_bytes(save("v1"))
        self.sync()
        self.assertEqual((rg / "Mario.sav").read_bytes(), save("v2"))

    def test_blank_save_never_wins(self):
        pc = self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("v1"))
        self.sync()
        (pc / "Mario.sav").write_bytes(b"\xff" * 8 * KB)
        self.sync()
        self.assertEqual((pc / "Mario.sav").read_bytes(), save("v1"))

    def test_deleted_file_comes_back(self):
        pc = self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("v1"))
        self.sync()
        (pc / "Mario.sav").unlink()
        self.sync()
        self.assertEqual((pc / "Mario.sav").read_bytes(), save("v1"))

    def test_no_overwrite_while_emulator_runs(self):
        pc = self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("v1"))
        self.sync()
        rg = self.folder("rg")
        self.programs = ["/usr/bin/melonDS"]
        self.assertIn("close the emulator", self.sync())
        self.assertFalse((rg / "Mario.sav").exists())

    def test_watch_waits_for_stable_save_and_does_not_pull_blind(self):
        pc = self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("v1"))
        with contextlib.redirect_stdout(io.StringIO()) as out:
            e = n.Engine(n.load_config())
            e.sync(watching=True)
            self.assertEqual(self.srv.files, {})
            e.sync(watching=True)
            self.assertEqual(self.remote(), save("v1"))
            rg = self.folder("rg")
            self.programs = None
            e = n.Engine(n.load_config())
            e.sync(watching=True)
            e.sync(watching=True)
        self.assertFalse((rg / "Mario.sav").exists())
        self.assertEqual(out.getvalue().count("newer save waiting"), 1)

    def test_roms_filter_names_and_link(self):
        pc = self.folder("pc")
        for g in ("Mario", "Zelda"):
            (pc / (g + ".sav")).write_bytes(save(g))
        self.sync()
        roms = self.tmp / "roms"
        roms.mkdir()
        (roms / "SM64DS.nds").touch()
        ra = self.folder("ra", "srm", nds_only=False, roms=str(roms))
        (ra / "Sonic.srm").write_bytes(save("snes", 8 * KB))
        self.sync()
        self.assertEqual([p.name for p in ra.iterdir()], ["Sonic.srm"])
        self.assertEqual(self.cli("link", "ra", "SM64DS", "Mario")[0], 0)
        self.sync()
        self.assertEqual((ra / "SM64DS.srm").read_bytes(), save("Mario"))
        self.assertEqual(len(self.srv.files), 2)

    def test_status_changes_nothing(self):
        pc = self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("v1"))
        self.assertIn("would upload", self.cli("status")[1])
        self.assertEqual(self.srv.files, {})

    def test_race_at_upload_is_refused(self):
        pc = self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("v1"))
        self.sync()
        d = n.Drive(n.load_config())
        stale = d.games()["mario"]
        self.srv.files["f0"]["revs"].append(save("other"))
        with self.assertRaises(n.SyncError):
            d.upload("Mario", save("v2"), stale)

    def test_run_syncs_around_the_game(self):
        pc = self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("v1"))
        new = self.tmp / "new"
        new.write_bytes(save("v2"))
        code, _ = self.cli("run", "--", "cp", str(new), str(pc / "Mario.sav"))
        self.assertEqual(code, 0)
        self.assertEqual(self.srv.files["f0"]["revs"], [save("v1"), save("v2")])


class XboxTest(Base):
    def setUp(self):
        super().setUp()
        pem = str(self.tmp / "x.pem")
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
                        "-subj", "/CN=xbox", "-keyout", pem, "-out", pem + ".c"],
                       check=True, capture_output=True)
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.load_cert_chain(pem + ".c", pem)
        self.box = serve(FakeXbox, tls, files={}, procs=["dwm.exe"], logins=[])
        self.addCleanup(self.box.server_close)
        self.addCleanup(self.box.shutdown)

    def xbox(self, **kw):
        self.device("hub", {"xbox": dict(type="xbox", host="127.0.0.1", nds_only=True,
                                         port=self.box.server_port, user="me", password="pw", **kw)})

    def test_both_ways(self):
        pc = self.folder("pc")
        (pc / "Pokemon & Co (USA).sav").write_bytes(save("v1"))
        self.sync()
        self.xbox()
        self.sync()
        self.assertEqual(self.box.files, {"Pokemon & Co (USA).srm": save("v1")})
        self.assertIn("cert", n.load_config()["targets"]["xbox"])
        self.box.files["Pokemon & Co (USA).srm"] = save("v2")
        self.sync()
        self.assertEqual(self.remote(), save("v2"))

    def test_waits_for_retroarch_to_close(self):
        pc = self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("v1"))
        self.sync()
        self.xbox()
        self.box.procs = ["RetroArch.exe"]
        self.assertIn("close the emulator", self.sync())
        self.assertEqual(self.box.files, {})

    def test_wrong_certificate_gets_no_password(self):
        self.xbox(cert="0" * 64)
        self.assertIn("certificate changed", self.sync(1))
        self.assertEqual(self.box.logins, [])


@unittest.skipUnless(ThreadedFTPServer, "pyftpdlib not installed")
class WiiUTest(Base):
    PATH = "/storage_usb/usr/save/00050000/10198c00/user/80000001/WUP-N-ABCE.save"

    def setUp(self):
        super().setUp()
        root = self.tmp / "wiiu"
        self.file = root / self.PATH[1:]
        self.file.parent.mkdir(parents=True)
        meta = root / "storage_usb/usr/title/00050000/10198c00/meta/meta.xml"
        meta.parent.mkdir(parents=True)
        meta.write_text("<menu><longname_en>Super Mario\n64 DS</longname_en></menu>")
        auth = DummyAuthorizer()
        auth.add_anonymous(str(root), perm="elradfmw")
        handler = type("H", (FTPHandler,), {"authorizer": auth, "permit_foreign_addresses": True})
        self.ftp = ThreadedFTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=self.ftp.serve_forever, daemon=True).start()
        self.addCleanup(self.ftp.close_all)
        self.port = self.ftp.address[1]

    def wiiu(self):
        self.device("hub", {"wiiu": {"type": "wiiu", "host": "127.0.0.1", "port": self.port,
                                     "games": {"Mario": self.PATH}}})

    def test_add_wizard(self):
        self.file.write_bytes(save("w", 8 * KB))
        self.device("hub", {})
        answers = iter(["2", "wiiu", "127.0.0.1", str(self.port), "1", "Mario"])
        with mock.patch("builtins.input", lambda _: next(answers)):
            code, out = self.cli("add")
        self.assertEqual(code, 0, out)
        self.assertEqual(n.load_config()["targets"]["wiiu"]["games"], {"Mario": self.PATH})

    def test_find(self):
        self.file.write_bytes(save("w", 8 * KB))
        self.wiiu()
        t = n.Engine(n.load_config()).target("wiiu")
        self.assertEqual(list(t.find()), [("Super Mario 64 DS", self.PATH, 8 * KB)])
        t.close()

    def test_both_ways_keeps_file_size(self):
        pc = self.folder("pc")
        (pc / "Mario.sav").write_bytes(save("v1"))
        self.sync()
        self.wiiu()
        self.assertIn("start the game", self.sync(1))
        self.file.write_bytes(b"\xff" * 8 * KB)
        self.sync()
        self.assertEqual(self.file.read_bytes(), save("v1", 8 * KB))
        self.file.write_bytes(save("v2", 8 * KB))
        self.sync()
        self.folder("pc")
        self.sync()
        self.assertEqual((pc / "Mario.sav").read_bytes(), save("v2"))

    def cut_off(self, keep):
        self.file.write_bytes(save("v1", 8 * KB))
        self.wiiu()
        self.sync()
        self.srv.files["f0"]["revs"].append(save("v2", 8 * KB))

        def broken(t, path, data):
            self.file.write_bytes(keep(data))
            raise n.SyncError("cable pulled")
        with mock.patch.object(n.WiiU, "write", broken):
            self.assertIn("DON'T PLAY", self.sync(1))

    def test_truncated_write_recovers(self):
        self.cut_off(lambda d: d[:100])
        self.assertIn("not a DS save size", self.sync(1))
        self.assertEqual(self.cli("resolve", "Mario", "--keep", "drive", "--target", "wiiu")[0], 0)
        self.assertEqual(self.file.read_bytes(), save("v2", 8 * KB))
        self.sync()

    def test_garbled_write_is_not_uploaded(self):
        self.cut_off(lambda d: b"?" * len(d))
        self.assertIn("CONFLICT", self.sync(1))
        self.assertEqual(self.remote(), save("v2", 8 * KB))

    def test_console_off_is_only_skipped(self):
        self.wiiu()
        self.ftp.close_all()
        self.assertIn("not reachable", self.sync())


if __name__ == "__main__":
    unittest.main()
