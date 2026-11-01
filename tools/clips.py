#!/usr/bin/env python3
"""Reads every clips/jobs/*.json and generates the clips that have no result in clips/out/<job>/ yet (fal.ai queue).

Job file: {"endpoint": "blackforestlabs/flux-3-max/image-to-video", "items": [{"id": "x", "prompt": "...",
           "image": "out/<job>/a-1.png", "end_image": optional path, "duration": 8, "seed": optional, "aspect_ratio": optional}]}
Output:   clips/out/<job>/<id>.json (endpoint, input without image data, seed, video url, cost lines from the billing API if readable).
          The mp4 stays on fal's CDN and is downloaded on the Mac: clips do not go into this repository.
Only the standard library: no installs on the runner.
"""
import base64, concurrent.futures as cf, glob, json, mimetypes, os, sys, time, urllib.request, urllib.error

KEY = os.environ.get("FAL_KEY", "").strip()
FAL = "https://queue.fal.run"
PARALLEL = int(os.environ.get("CLIPS_PARALLEL", "4"))


def req(method, url, body=None, timeout=120):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(url, data=data, method=method,
                               headers={"Authorization": f"Key {KEY}", "Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=timeout) as f:
        return json.load(f)


def data_uri(path):
    mime = mimetypes.guess_type(path)[0] or "image/png"
    return f"data:{mime};base64," + base64.b64encode(open(path, "rb").read()).decode()


def balance():
    """Account balance if this key may read it, otherwise the reason: proof of what a clip cost."""
    try:
        return req("GET", "https://api.fal.ai/v1/account/billing?expand=credits", timeout=30)
    except urllib.error.HTTPError as e:
        return f"HTTP {e.code} {e.read().decode('utf-8', 'ignore')[:200]}"
    except Exception as e:
        return str(e)[:200]


def one(job, name, it):
    dst = os.path.join("clips", "out", name, it["id"] + ".json")
    endpoint = it.get("endpoint", job.get("endpoint", "blackforestlabs/flux-3-max/image-to-video"))
    body = {"prompt": it["prompt"], "image_url": data_uri(it["image"]), "duration": it.get("duration", 8),
            "resolution": "720p", "generate_audio": it.get("generate_audio", True), "aspect_ratio": it.get("aspect_ratio", "16:9")}
    if it.get("end_image"):
        body["end_image_url"] = data_uri(it["end_image"])
    if "seed" in it:
        body["seed"] = it["seed"]
    rec = {"id": it["id"], "endpoint": endpoint, "prompt": it["prompt"], "image": it["image"], "end_image": it.get("end_image"),
           "duration": body["duration"], "resolution": body["resolution"], "generate_audio": body["generate_audio"]}
    try:
        sub = req("POST", f"{FAL}/{endpoint}", body, timeout=180)
        rec["request_id"] = sub.get("request_id")
        t0 = time.time()
        while True:
            st = req("GET", sub["status_url"])
            if st.get("status") == "COMPLETED":
                break
            if time.time() - t0 > 1500:
                raise RuntimeError(f"timeout, last status {st.get('status')}")
            time.sleep(8)
        res = req("GET", sub["response_url"], timeout=180)
        rec.update({"seed": res.get("seed"), "video": res.get("video"), "timings": res.get("timings"), "seconds": round(time.time() - t0)})
        json.dump(rec, open(dst, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(it["id"], "ok", rec["seconds"], "s")
    except urllib.error.HTTPError as e:
        rec["error"] = f"HTTP {e.code} {e.read().decode('utf-8', 'ignore')[:600]}"
    except Exception as e:
        rec["error"] = str(e)[:600]
    if "error" in rec:                                  # not the result file: the next push retries this clip on purpose only if the job asks
        json.dump(rec, open(dst + ".error", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(it["id"], "FAILED", rec["error"])
    return rec


def main():
    if not KEY:
        sys.exit("no FAL_KEY / CLAUDECODE secret")
    print("balance before:", json.dumps(balance(), ensure_ascii=False)[:600])
    todo = []
    for path in sorted(glob.glob("clips/jobs/*.json")):
        job = json.load(open(path, encoding="utf-8"))
        name = os.path.splitext(os.path.basename(path))[0]
        os.makedirs(os.path.join("clips", "out", name), exist_ok=True)
        for it in job["items"]:
            dst = os.path.join("clips", "out", name, it["id"] + ".json")
            if os.path.exists(dst) or (os.path.exists(dst + ".error") and not job.get("retry_errors")):
                continue
            if not os.path.exists(it["image"]) or (it.get("end_image") and not os.path.exists(it["end_image"])):
                print(it["id"], "SKIPPED, image missing"); continue
            todo.append((job, name, it))
    with cf.ThreadPoolExecutor(PARALLEL) as ex:
        list(ex.map(lambda a: one(*a), todo))
    print("balance after:", json.dumps(balance(), ensure_ascii=False)[:600])


if __name__ == "__main__":
    main()
