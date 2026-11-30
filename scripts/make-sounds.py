"""Makes Waypoint's sound library (desktop/data/sounds) with ElevenLabs. A build-time tool: the app ships the files and
never calls ElevenLabs. Standard library only; the key comes from ELEVENLABS_API_KEY (process env, else
HKCU\\Environment) and is never printed. Files already made are skipped, so it can run again after a failure.

usage: uv run --no-project --python 3.11 python -I scripts/make-sounds.py [id ...]
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request

API = "https://api.elevenlabs.io"
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "desktop", "data", "sounds")
_key = None


def key():
    global _key
    if _key:
        return _key
    k = os.environ.get("ELEVENLABS_API_KEY")
    if not k and sys.platform == "win32":
        import winreg

        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as h:
                k = winreg.QueryValueEx(h, "ELEVENLABS_API_KEY")[0]
        except OSError:
            k = None
    if not k:
        sys.exit("ELEVENLABS_API_KEY is not set")
    _key = k.strip()
    return _key


def post(path, body):
    req = urllib.request.Request(
        API + path,
        data=json.dumps(body).encode("utf-8"),
        method="POST",
        headers={"xi-api-key": key(), "Content-Type": "application/json", "Accept": "*/*"},
    )
    try:
        with urllib.request.urlopen(req, timeout=900) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def ask(path, body, fmt):
    for attempt in range(5):
        status, data = post(f"{path}?output_format={fmt}", body)
        if status != 429:
            return status, data
        time.sleep(6 * (attempt + 1))
    return status, data


def make(s):
    if s["kind"] == "music":
        body = {"model_id": "music_v2_5", "prompt": s["prompt"], "music_length_ms": int(s["seconds"] * 1000), "force_instrumental": True}
        status, data = ask("/v1/music", body, "mp3_44100_96")
        if status in (400, 422) and b"force_instrumental" in data:
            body.pop("force_instrumental")
            status, data = ask("/v1/music", body, "mp3_44100_96")
        return status, data
    body = {"text": s["prompt"], "model_id": "eleven_text_to_sound_v2", "duration_seconds": s["seconds"], "prompt_influence": 0.5}
    if s["kind"] == "ambience":
        body["loop"] = True
    fmt = "mp3_44100_96" if s["kind"] == "ambience" else "mp3_44100_128"
    status, data = ask("/v1/sound-generation", body, fmt)
    if status in (400, 422) and b"loop" in data and "loop" in body:
        body.pop("loop")
        status, data = ask("/v1/sound-generation", body, fmt)
    return status, data


def main():
    catalog = json.load(open(os.path.join(ROOT, "catalog.json"), encoding="utf-8"))["sounds"]
    only = set(sys.argv[1:])
    made = failed = 0
    for s in catalog:
        if only and s["id"] not in only:
            continue
        out = os.path.join(ROOT, s["id"] + ".mp3")
        if os.path.exists(out):
            continue
        t = time.time()
        status, data = make(s)
        if status != 200 or len(data) < 1000:
            failed += 1
            print(f"{s['id']}: {status} {data[:300].decode('utf-8', 'replace')}", flush=True)
            continue
        open(out, "wb").write(data)
        made += 1
        print(f"{s['id']}: {len(data) // 1024} KB in {time.time() - t:.0f}s", flush=True)
    print(f"done: {made} made, {failed} failed", flush=True)


if __name__ == "__main__":
    main()
