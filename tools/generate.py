#!/usr/bin/env python3
"""Reads every jobs/*.json and generates the images that are not in out/<job>/ yet.

Job file: {"model": optional, "items": [{"id": "ta-kot", "prompt": "...", "ref": "ref/x.png" or a list (optional), "size": "512"/"1K"/"2K" (optional, per item or job; default 512),
            "n": 4, "aspect": "1:1"}]}
Output:   out/<job file name>/<id>-<k>.png  (+ out/<job>/log.txt with the model used / errors)
Only the standard library: no installs on the runner.
"""
import base64, glob, json, os, sys, time, urllib.request, urllib.error

KEY = os.environ.get("GEMINI_API_KEY", "").strip()
API = "https://generativelanguage.googleapis.com/v1beta"
CANDIDATES = ["gemini-3.1-flash-image", "gemini-3.1-flash-image-preview", "gemini-2.5-flash-image", "gemini-2.5-flash-image-preview"]


def call(model, body):
    req = urllib.request.Request(f"{API}/models/{model}:generateContent", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "x-goog-api-key": KEY}, method="POST")
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.load(r)


def image_models():
    try:
        req = urllib.request.Request(f"{API}/models?pageSize=200", headers={"x-goog-api-key": KEY})
        with urllib.request.urlopen(req, timeout=60) as r:
            names = [m["name"].split("/", 1)[1] for m in json.load(r).get("models", [])]
        return [n for n in names if "image" in n]
    except Exception as e:
        return [f"(list failed: {e})"]


def main():
    if not KEY:
        sys.exit("GEMINI_API_KEY secret is missing")
    avail = image_models()
    print("image models:", avail)
    for path in sorted(glob.glob("jobs/*.json")):
        job = json.load(open(path, encoding="utf-8"))
        name = os.path.splitext(os.path.basename(path))[0]
        out = os.path.join("out", name)
        os.makedirs(out, exist_ok=True)
        log = open(os.path.join(out, "log.txt"), "a", encoding="utf-8")
        models = ([job["model"]] if job.get("model") else []) + [m for m in CANDIDATES if m in avail] + CANDIDATES
        for it in job["items"]:
            for k in range(1, it.get("n", 2) + 1):
                dst = os.path.join(out, f"{it['id']}-{k}.png")
                if os.path.exists(dst):
                    continue
                parts = [{"text": it["prompt"]}]
                for ref in ([it["ref"]] if isinstance(it.get("ref"), str) else it.get("ref") or []):       # one path or a list of reference pictures
                    data = base64.b64encode(open(ref, "rb").read()).decode()
                    mime = "image/png" if ref.endswith(".png") else "image/jpeg"
                    parts.append({"inline_data": {"mime_type": mime, "data": data}})
                body = {"contents": [{"parts": parts}],
                        "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": it.get("aspect", "1:1"),
                                                                                   "imageSize": it.get("size", job.get("size", "512"))}}}
                done = False
                for model in dict.fromkeys(models):
                    try:
                        resp = call(model, body)
                    except urllib.error.HTTPError as e:
                        msg = e.read().decode("utf-8", "ignore")[:300]
                        log.write(f"{it['id']}-{k} {model}: HTTP {e.code} {msg}\n")
                        if e.code in (400, 404) and ("not found" in msg.lower() or "not supported" in msg.lower() or "imageConfig" in msg):
                            continue
                        if e.code == 429:
                            time.sleep(20)
                        break
                    except Exception as e:
                        log.write(f"{it['id']}-{k} {model}: {e}\n")
                        break
                    for c in resp.get("candidates", []):
                        for p in c.get("content", {}).get("parts", []):
                            d = p.get("inlineData") or p.get("inline_data")
                            if d and d.get("data"):
                                open(dst, "wb").write(base64.b64decode(d["data"]))
                                done = True
                                break
                        if done:
                            break
                    log.write(f"{it['id']}-{k} {model} {body['generationConfig']['imageConfig']['imageSize']}: {'ok' if done else 'no image ' + json.dumps(resp)[:300]}\n")
                    break
                print(it["id"], k, "ok" if done else "FAILED")
        log.close()


if __name__ == "__main__":
    main()
