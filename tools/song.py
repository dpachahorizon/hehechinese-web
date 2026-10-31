#!/usr/bin/env python3
"""Reads every songs/jobs/*.json and generates the takes that are not in songs/out/<job>/ yet.

Job file: {"items": [{"id": "zw1-l6", "model": "lyria-3.5", "style": "...", "lyrics": "...", "n": 2}]}; without "lyrics": instrumental
Output:   songs/out/<job>/<id>-<k>.mp3, <id>-<k>.txt (text the model returned), log.txt
Only the standard library: no installs on the runner.
"""
import base64, glob, json, os, sys, time, urllib.request, urllib.error

KEY = os.environ.get("GEMINI_API_KEY", "").strip()
FAL_KEY = os.environ.get("FAL_KEY", "").strip()
FAL = "https://queue.fal.run"
API = "https://generativelanguage.googleapis.com/v1beta"


def req(method, url, body=None, timeout=900):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(url, data=data, method=method,
                               headers={"Content-Type": "application/json", "x-goog-api-key": KEY})
    with urllib.request.urlopen(r, timeout=timeout) as resp:
        return json.load(resp)


def find_audio(node):
    """Returns (base64 string, mime) of the first audio payload anywhere in the response."""
    if isinstance(node, dict):
        mime = str(node.get("mime_type") or node.get("mimeType") or "")
        data = node.get("data")
        if isinstance(data, str) and len(data) > 1000 and ("audio" in mime or node.get("type") == "audio"):
            return data, mime
        for v in node.values():
            hit = find_audio(v)
            if hit:
                return hit
    elif isinstance(node, list):
        for v in node:
            hit = find_audio(v)
            if hit:
                return hit
    return None


def find_text(node, out):
    if isinstance(node, dict):
        if node.get("type") == "text" and isinstance(node.get("text"), str):
            out.append(node["text"])
        for v in node.values():
            find_text(v, out)
    elif isinstance(node, list):
        for v in node:
            find_text(v, out)
    return out


def shrink(node):
    """Response for the log, with long payloads cut."""
    if isinstance(node, dict):
        return {k: shrink(v) for k, v in node.items()}
    if isinstance(node, list):
        return [shrink(v) for v in node]
    if isinstance(node, str) and len(node) > 300:
        return node[:60] + f"...<{len(node)} chars>"
    return node


def generate(model, prompt, log):
    resp = req("POST", f"{API}/interactions", {"model": model, "input": prompt})
    # long jobs may come back unfinished: poll the interaction until it has audio
    t0 = time.time()
    while not find_audio(resp) and resp.get("id") and str(resp.get("status", "")).lower() in ("in_progress", "pending", "running", "queued"):
        if time.time() - t0 > 900:
            break
        time.sleep(10)
        resp = req("GET", f"{API}/interactions/{resp['id']}")
    log.write(json.dumps(shrink(resp), ensure_ascii=False)[:4000] + "\n")
    return resp


def fal_req(method, url, body=None, timeout=300):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(url, data=data, method=method,
                               headers={"Content-Type": "application/json", "Authorization": f"Key {FAL_KEY}"})
    with urllib.request.urlopen(r, timeout=timeout) as resp:
        return json.load(resp)


def fal_generate(app, it, log):
    """fal.ai queue: submit, poll, fetch result, download the audio. Returns (bytes, ext)."""
    lyrics = "\n".join(l.strip().lower() if l.strip().startswith("[") else l for l in it["lyrics"].split("\n"))
    body = {"prompt": it.get("fal_prompt", it["style"])[:2000], "lyrics": lyrics, "duration": it.get("duration", 70)}
    for k in ("guidance_scale", "num_inference_steps", "seed"):   # optional model knobs, passed through as given
        if k in it:
            body[k] = it[k]
    if "fal_body" in it:                      # endpoint with its own input shape (e.g. fal-ai/minimax-music): sent as given
        body = it["fal_body"]
    sub = fal_req("POST", f"{FAL}/{app}", body)
    log.write(json.dumps(shrink(sub), ensure_ascii=False)[:2000] + "\n")
    t0 = time.time()
    while True:
        st = fal_req("GET", sub["status_url"])
        if st.get("status") == "COMPLETED":
            break
        if time.time() - t0 > 900:
            raise RuntimeError(f"fal timeout, last status {st.get('status')}")
        time.sleep(5)
    res = fal_req("GET", sub["response_url"])
    log.write(json.dumps(shrink(res), ensure_ascii=False)[:2000] + "\n")
    url = res["audio"]["url"]
    with urllib.request.urlopen(url, timeout=300) as r:
        data = r.read()
    ext = ".wav" if url.lower().split("?")[0].endswith(".wav") or "wav" in str(res["audio"].get("content_type", "")) else ".mp3"
    return data, ext


def main():
    if not KEY and not FAL_KEY:
        sys.exit("no GEMINI_API_KEY / FAL_KEY secret")
    for path in sorted(glob.glob("songs/jobs/*.json")):
        job = json.load(open(path, encoding="utf-8"))
        name = os.path.splitext(os.path.basename(path))[0]
        out = os.path.join("songs", "out", name)
        os.makedirs(out, exist_ok=True)
        log = open(os.path.join(out, "log.txt"), "a", encoding="utf-8")
        for it in job["items"]:
            model = it.get("model", "lyria-3.5")
            prompt = it["style"].strip()         # no "lyrics" in the item = instrumental (backing tracks of the lesson videos)
            if it.get("lyrics"):
                prompt += "\n\n" + it.get("lyrics_intro", "Lyrics:").strip() + "\n" + it["lyrics"].strip()
            for k in range(1, it.get("n", 2) + 1):
                dst = os.path.join(out, f"{it['id']}-{k}.mp3")
                if os.path.exists(dst):
                    continue
                if os.path.exists(dst[:-4] + ".wav"):
                    continue
                log.write(f"\n== {time.strftime('%Y-%m-%d %H:%M:%S')} {it['id']}-{k} model={model}\n")
                if model.startswith("fal:"):
                    if not FAL_KEY:
                        log.write("FAL_KEY secret is missing\n")
                        print(f"{it['id']}-{k}: FAL_KEY secret is missing")
                        continue
                    try:
                        data, ext = fal_generate(model[4:], it, log)
                    except urllib.error.HTTPError as e:
                        log.write(f"HTTP {e.code}: {e.read().decode(errors='replace')[:2000]}\n")
                        print(f"{it['id']}-{k}: HTTP {e.code}")
                        continue
                    except Exception as e:
                        log.write(f"ERROR {e!r}\n")
                        print(f"{it['id']}-{k}: {e!r}")
                        continue
                    dst = dst[:-4] + ext
                    open(dst, "wb").write(data)
                    print(f"{it['id']}-{k}: {len(data)} bytes ({model})")
                    continue
                try:
                    resp = generate(model, prompt, log)
                except urllib.error.HTTPError as e:
                    log.write(f"HTTP {e.code}: {e.read().decode(errors='replace')[:2000]}\n")
                    print(f"{it['id']}-{k}: HTTP {e.code}")
                    continue
                except Exception as e:
                    log.write(f"ERROR {e!r}\n")
                    print(f"{it['id']}-{k}: {e!r}")
                    continue
                hit = find_audio(resp)
                if not hit:
                    log.write("no audio in response\n")
                    print(f"{it['id']}-{k}: no audio")
                    continue
                data, mime = hit
                ext = ".wav" if "wav" in mime else ".mp3"
                dst = dst[:-4] + ext
                open(dst, "wb").write(base64.b64decode(data))
                open(os.path.join(out, f"{it['id']}-{k}.txt"), "w", encoding="utf-8").write("\n".join(find_text(resp, [])))
                print(f"{it['id']}-{k}: {os.path.getsize(dst)} bytes, {mime}")
        log.close()


if __name__ == "__main__":
    main()
