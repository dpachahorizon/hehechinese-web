#!/usr/bin/env python3
"""MP3 podcastu poza repo: Bunny Storage → https://media.hehechinese.com (zadanie 2026-10-28-mp3-poza-repo.md).

    python3 media-upload.py               wysyła z media-manifest.json pliki, których nie ma jeszcze w Storage (podaje rozmiar, pyta o zgodę)
    python3 media-upload.py --yes         bez pytania (na stałym łączu)
    python3 media-upload.py --check       nic nie wysyła: porównuje manifest ze Storage i zapisuje w manifeście, co już tam jest
    python3 media-upload.py --dir <katalog> --dest podcast/audio [--report raport.json]
                                          wszystkie *.mp3 z katalogu (GitHub Actions: workflow media.yml na gałęzi studio)

Manifest (wideo-lekcje/media-manifest.json, pisze go build-podcast.py): {"podcast/audio/<plik>.mp3": {size, sha256, src, uploaded}}.
Zasady: istniejącej nazwy nigdy nie nadpisuje (zmieniony plik = nowa nazwa -vN); ten sam plik (rozmiar + SHA-256) = pominięty;
po wysłaniu ponowna lista katalogu i porównanie rozmiaru i sumy (Bunny liczy SHA-256 i sprawdza nagłówek Checksum przy PUT).
Łącze: z Maca idzie tylko to, co pokaże pytanie (MP3 nowego tomu ok. 120–150 MB) — Dave może poczekać na stałe łącze.
Hasło Storage (FTP & API Access → Password): w Actions zmienna BUNNY_STORAGE_KEY (sekret repo), na Macu Pęk kluczy
(security find-generic-password -s hehechinese-bunny -w). Nigdy w plikach ani w logu.
Kopia w repo strony: gałąź studio, tools/media-upload.py (ten sam plik — po zmianie skopiuj).
"""
import argparse, datetime, glob, hashlib, http.client, json, os, subprocess, sys, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
MANIFEST = os.path.join(HERE, "media-manifest.json")
HOST = "storage.bunnycdn.com"            # region Frankfurt
ZONE = "hehechinese-media"
PUBLIC = "https://media.hehechinese.com"


def key():
    k = os.environ.get("BUNNY_STORAGE_KEY")
    if not k:
        r = subprocess.run(["security", "find-generic-password", "-s", "hehechinese-bunny", "-w"], capture_output=True, text=True)
        k = r.stdout.strip()
    if not k:
        sys.exit("brak hasła Storage: BUNNY_STORAGE_KEY albo Pęk kluczy (hehechinese-bunny)")
    return k


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def call(method, path, body=None, headers=None):
    c = http.client.HTTPSConnection(HOST, timeout=300)
    c.request(method, "/%s/%s" % (ZONE, urllib.parse.quote(path)), body=body, headers=dict(headers or {}, AccessKey=KEY))
    r = c.getresponse()
    data = r.read()
    c.close()
    return r.status, data


def listdir(d):
    """{nazwa: (rozmiar, sha256)} katalogu w Storage; katalog, którego nie ma = pusty"""
    st, data = call("GET", d.strip("/") + "/", headers={"Accept": "application/json"})
    if st == 404:
        return {}
    if st != 200:
        sys.exit("lista %s: HTTP %d %s" % (d, st, data[:200]))
    return {o["ObjectName"]: (o["Length"], (o.get("Checksum") or "").lower()) for o in json.loads(data) if not o["IsDirectory"]}


def put(local, remote, digest):
    with open(local, "rb") as f:
        st, data = call("PUT", remote, body=f, headers={"Content-Type": "application/octet-stream", "Checksum": digest.upper(),
                                                         "Content-Length": str(os.path.getsize(local))})
    return st in (200, 201), "HTTP %d %s" % (st, data[:120].decode("utf-8", "replace"))


def plan(items):
    """items: [(plik lokalny, ścieżka w Storage)] → (do wysłania, już są, konflikty); jedna lista na katalog"""
    remote, todo, have, clash = {}, [], [], []
    for local, path in items:
        d, name = os.path.split(path)
        if d not in remote:
            remote[d] = listdir(d)
        size, digest = os.path.getsize(local), sha256(local)
        r = remote[d].get(name)
        (todo if r is None else have if r == (size, digest) else clash).append((local, path, size, digest))
    return todo, have, clash


def upload(todo):
    done, bad = [], []
    for i, (local, path, size, digest) in enumerate(todo, 1):
        ok, msg = put(local, path, digest)
        print("  %3d/%d %s %s (%.1f MB)%s" % (i, len(todo), "ok  " if ok else "BŁĄD", path, size / 1e6, "" if ok else " — " + msg), flush=True)
        (done if ok else bad).append((local, path, size, digest))
    # weryfikacja: ponowna lista katalogów, rozmiar i SHA-256 jak lokalnie
    lists = {d: listdir(d) for d in {os.path.dirname(p) for _, p, _, _ in done}}
    for t in list(done):
        local, path, size, digest = t
        if lists[os.path.dirname(path)].get(os.path.basename(path)) != (size, digest):
            print("  BŁĄD po wysłaniu: %s — rozmiar/suma w Storage inne niż lokalnie" % path)
            done.remove(t)
            bad.append(t)
    return done, bad


def report(todo, have, clash, done, bad, path=None):
    mb = lambda l: sum(t[2] for t in l) / 1e6
    print("wysłane %d (%.1f MB), już były %d, konflikty nazw %d, błędy %d" % (len(done), mb(done), len(have), len(clash), len(bad)))
    for _, p, _, _ in clash:
        print("  KONFLIKT %s: w Storage jest inny plik o tej nazwie — nie nadpisuję (nowa wersja = nowa nazwa -vN)" % p)
    if path:
        os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        row = lambda t: {"path": t[1], "size": t[2], "sha256": t[3], "url": "%s/%s" % (PUBLIC, t[1])}
        json.dump({"date": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                   "uploaded": [row(t) for t in done], "present": [row(t) for t in have],
                   "clash": [row(t) for t in clash], "failed": [row(t) for t in bad]}, open(path, "w"), indent=1)
    return 1 if clash or bad else 0


def load():
    return json.load(open(MANIFEST, encoding="utf-8")) if os.path.exists(MANIFEST) else {}


def save(m):
    json.dump(dict(sorted(m.items())), open(MANIFEST, "w", encoding="utf-8"), indent=1, ensure_ascii=False)


def main():
    global KEY
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir")
    ap.add_argument("--dest", default="podcast/audio")
    ap.add_argument("--report")
    ap.add_argument("--yes", action="store_true")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    KEY = key()
    if a.dir:                                                   # Actions: pliki z checkoutu repo
        items = [(f, "%s/%s" % (a.dest.strip("/"), os.path.basename(f))) for f in sorted(glob.glob(os.path.join(a.dir, "*.mp3")))]
        if not items:
            sys.exit("brak *.mp3 w %s" % a.dir)
        todo, have, clash = plan(items)
        print("%s → %s/%s/: %d plików, do wysłania %d (%.1f MB)" % (a.dir, HOST, ZONE, len(items), len(todo), sum(t[2] for t in todo) / 1e6))
        done, bad = upload(todo)
        sys.exit(report(todo, have, clash, done, bad, a.report))
    m = load()                                                  # Mac: pozycje z manifestu
    items, missing = [], []
    for path, e in m.items():
        src = os.path.join(HERE, e.get("src") or "")
        if e.get("src") and os.path.exists(src) and sha256(src) == e["sha256"]:
            items.append((src, path))
        elif not e.get("uploaded"):
            missing.append(path)
    for p in missing:
        print("  BRAK źródła %s (%s) — nie ma czego wysłać" % (p, m[p].get("src")))
    todo, have, clash = plan(items)
    today = datetime.date.today().isoformat()
    for _, p, _, _ in have:
        m[p]["uploaded"] = m[p].get("uploaded") or today
    save(m)
    mb = sum(t[2] for t in todo) / 1e6
    print("manifest: %d plików; w Storage %d, do wysłania %d (%.1f MB), konflikty %d" % (len(m), len(have), len(todo), mb, len(clash)))
    if a.check or not todo:
        sys.exit(report([], have, clash, [], [], None) or (1 if missing else 0))
    if not a.yes:
        if not sys.stdin.isatty():
            sys.exit("wysłanie %.1f MB z tego Maca wymaga zgody: uruchom w terminalu albo z --yes" % mb)
        if input("Wysłać %d plików, %.1f MB, z łącza tego Maca? [t/N] " % (len(todo), mb)).strip().lower() not in ("t", "tak", "y", "yes"):
            sys.exit("nic nie wysłano")
    done, bad = upload(todo)
    for _, p, _, _ in done:
        m[p]["uploaded"] = today
    save(m)
    sys.exit(report(todo, have, clash, done, bad, None))


if __name__ == "__main__":
    main()
