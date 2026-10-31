#!/usr/bin/env python3
"""Transcribes every take in songs/out/ that has no <take>.asr.json yet (faster-whisper, Mandarin, no lyrics hint)
and compares the transcript with the job's lyrics: character error rate on Chinese characters only.
A sieve against garbled takes, not a judge of tones."""
import glob, json, os, re, subprocess, sys

HAN = re.compile(r"[一-鿿]")


def han(s):
    return "".join(HAN.findall(s))


def cer(ref, hyp):
    d = list(range(len(hyp) + 1))
    for i, a in enumerate(ref, 1):
        prev, d[0] = d[0], i
        for j, b in enumerate(hyp, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (a != b))
    return d[len(hyp)] / max(1, len(ref))


def load(path):
    """16 kHz mono float32 via ffmpeg (PyAV versions clash with faster-whisper)."""
    import numpy as np
    import imageio_ffmpeg
    raw = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0


def main():
    from faster_whisper import WhisperModel
    model = WhisperModel(os.environ.get("WHISPER_MODEL", "medium"), device="cpu", compute_type="int8")
    for job_path in sorted(glob.glob("songs/jobs/*.json")):
        job = json.load(open(job_path, encoding="utf-8"))
        name = os.path.splitext(os.path.basename(job_path))[0]
        for it in job["items"]:
            instrumental = not it.get("lyrics")      # backing track: a sieve against voices — words found with VAD, any language
            ref = han(re.sub(r"\[[^\]]*\]", "", it.get("lyrics", "")))
            for audio in sorted(glob.glob(f"songs/out/{name}/{it['id']}-*.mp3") + glob.glob(f"songs/out/{name}/{it['id']}-*.wav")):
                dst = os.path.splitext(audio)[0] + ".asr.json"
                if os.path.exists(dst):
                    continue
                segs, info = model.transcribe(load(audio), language=None if instrumental else "zh", word_timestamps=True, vad_filter=instrumental)
                segs = list(segs)
                words = [{"w": w.word, "s": round(w.start, 2), "e": round(w.end, 2)} for s in segs for w in (s.words or [])]
                text = "".join(s.text for s in segs)
                score = round(cer(ref, han(text)), 3)
                json.dump({"cer": score, "instrumental": instrumental, "n_words": len(words), "duration": round(info.duration, 1), "text": text, "words": words},
                          open(dst, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
                print(f"{audio}: CER {score}  {text[:120]}")


if __name__ == "__main__":
    sys.exit(main())
