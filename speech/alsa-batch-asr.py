"""Linux ALSA FIFO round trip, VAD, saved-WAV ASR and Mandarin scoring.

Run with --help. Use a fresh output directory. All recognition is local.
The FIFO uses ALSA file PCMs, without a sound card or a real-time clock.
"""
import argparse
import ctypes as ct
import hashlib
import json
import multiprocessing as mp
import os
from pathlib import Path
import re
import tempfile
import time
import unicodedata
import wave

RATE, STEP = 16000, 320  # mono s16le, 20 ms
GAP = 24_000            # 1.5 s between cases
SILENCE = bytes(2 * GAP)


def require(value, msg):
    if not value:
        raise ValueError(msg)


def write_json(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf8")


def wav_read(path):
    with wave.open(str(path), "rb") as w:
        require((w.getnchannels(), w.getsampwidth(), w.getframerate()) == (1, 2, RATE),
                f"{path}: expected mono 16 kHz s16le WAV")
        data = w.readframes(w.getnframes())
        require(data and len(data) == 2 * w.getnframes(), f"{path}: empty or truncated")
        return data


def wav_write(path, pcm):
    with wave.open(str(path), "wb") as w:
        w.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        w.writeframes(pcm)


def endpoint(config, device, path, frames, capture):
    # Separate processes isolate the temporary ALSA configuration from the host.
    os.environ["ALSA_CONFIG_PATH"] = str(config)
    lib = ct.CDLL("libasound.so.2")
    lib.snd_strerror.restype = ct.c_char_p
    handle = ct.c_void_p()

    def checked(n):
        if n < 0:
            raise OSError(f"{device}: {lib.snd_strerror(n).decode()} ({n})")
        return n

    checked(lib.snd_pcm_open(ct.byref(handle), device.encode(), int(capture), 0))
    try:
        fmt = checked(lib.snd_pcm_format_value(b"S16_LE"))
        # SND_PCM_ACCESS_RW_INTERLEAVED is 3. Fail on xrun instead of hiding loss.
        checked(lib.snd_pcm_set_params(handle, fmt, 3, 1, RATE, 0, 80000))
        op = lib.snd_pcm_readi if capture else lib.snd_pcm_writei
        op.restype = ct.c_long
        payload = bytearray(2 * frames) if capture else bytearray(wav_read(path))
        require(len(payload) == frames * 2, "PCM length mismatch")
        buf = (ct.c_char * len(payload)).from_buffer(payload)
        pos = 0
        while pos < frames:
            n = checked(op(handle, ct.byref(buf, 2 * pos), ct.c_ulong(min(STEP, frames-pos))))
            require(n, f"{device}: no progress at sample {pos}")
            pos += n
        if capture:
            wav_write(path, payload)
        else:
            checked(lib.snd_pcm_drain(handle))
    finally:
        lib.snd_pcm_close(handle)


def transfer(folder, frames):
    with tempfile.TemporaryDirectory(dir="/tmp") as directory:
        fifo = Path(directory) / "audio.fifo"
        os.mkfifo(fifo, 0o600)
        conf = Path(directory) / "alsa.conf"
        conf.write_text('pcm.sink { type null }\n'
                        f'pcm.tx {{ type file slave.pcm "sink" file "{fifo}" format "raw" }}\n'
                        f'pcm.rx {{ type file slave.pcm "sink" file "/dev/null" infile "{fifo}" format "raw" }}\n')
        ctx = mp.get_context("spawn")
        jobs = [ctx.Process(target=endpoint, args=(conf, dev, folder / name, frames, rx))
                for dev, name, rx in [("rx", "capture.wav", True), ("tx", "play.wav", False)]]
        deadline = time.monotonic() + max(30, frames / RATE)
        try:
            for job in jobs:
                job.start()
            while any(job.is_alive() for job in jobs):
                if any(job.exitcode not in (None, 0) for job in jobs):
                    raise RuntimeError("ALSA endpoint failed")
                if time.monotonic() > deadline:
                    raise TimeoutError("ALSA FIFO timed out")
                time.sleep(0.02)
            require(all(job.exitcode == 0 for job in jobs), "ALSA transfer failed")
        finally:
            for job in jobs:
                if job.is_alive():
                    job.terminate()
                if job.pid is not None:
                    job.join()


def split(pcm):
    """Yield [start,end) sample indices on the recording's time axis."""
    import webrtcvad
    vad = webrtcvad.Vad(2)
    start = None
    last = 0
    frames = len(pcm) // 2
    for pos in range(0, frames, STEP):
        frame = pcm[2*pos:2*(pos+STEP)].ljust(2*STEP, b"\0")
        if vad.is_speech(frame, RATE):
            if start is None:
                start = max(0, pos - 10*STEP)  # 200 ms pre-roll
            last = pos + STEP
        elif start is not None and pos + STEP - last >= 40*STEP:
            yield start, min(frames, last + 10*STEP)
            start = None
    if start is not None:
        yield start, min(frames, last + 10*STEP)


def normalize(s):
    s = unicodedata.normalize("NFKC", s).casefold()
    return "".join(c for c in s if not c.isspace() and unicodedata.category(c)[0] != "P")


def edits(ref, hyp):
    """Minimum edit path as (errors, substitutions, deletions, insertions)."""
    prev = [(i, 0, 0, i) for i in range(len(hyp)+1)]
    for j, char in enumerate(ref, 1):
        row = [(j, 0, j, 0)]
        for i, predicted in enumerate(hyp, 1):
            a, b, c = prev[i-1], prev[i], row[-1]
            d = int(char != predicted)
            row.append(min((a[0]+d, a[1]+d, a[2], a[3]),
                           (b[0]+1, b[1], b[2]+1, b[3]),
                           (c[0]+1, c[1], c[2], c[3]+1), key=lambda x: x[0]))
        prev = row
    return prev[-1]


def metrics(rows, key, extra=0):
    totals = [extra, 0, 0, extra]
    letters = correct = 0
    for row in rows:
        ref, hyp = normalize(row["ref"]), normalize(row[key])
        err = edits(ref, hyp)
        totals = [a+b for a,b in zip(totals, err)]
        row[key+"_sdi"] = list(err[1:])
        correct += int(err[0] == 0)
        letters += len(ref)
    return dict(characters=letters, errors=totals[0], S=totals[1], D=totals[2], I=totals[3],
                cer=totals[0]/letters, exact=correct, sentences=len(rows), exact_rate=correct/len(rows))


def run(args):
    import numpy as np
    import sherpa_onnx
    import webrtcvad
    cases = [json.loads(s) for s in args.manifest.read_text(encoding="utf8").splitlines() if s.strip()]
    require(args.batch_size > 0 and cases, "empty manifest or invalid batch size")
    ids = [r["id"] for r in cases]
    require(len(ids) == len(set(ids)) and all(re.fullmatch("[a-zA-Z0-9_-]+", k) for k in ids),
            "IDs must be unique and use letters, numbers, underscores or hyphens")
    require(args.mute is None or args.mute in ids, "unknown mute ID")
    require(all(normalize(r["ref"]) for r in cases), "empty reference")
    model = args.model / "model.int8.onnx"
    asr = sherpa_onnx.OfflineRecognizer.from_sense_voice(
        model=str(model), tokens=str(args.model / "tokens.txt"), language="zh",
        num_threads=3, provider="cpu", use_itn=False)

    def recognize(path):
        x = np.frombuffer(wav_read(path), dtype="<i2").astype(np.float32) / 32768
        stream = asr.create_stream()
        stream.accept_waveform(RATE, x)
        asr.decode_stream(stream)
        return stream.result.text.strip()

    args.out.mkdir(parents=True, exist_ok=False)
    extras, batches = [], []
    for ix in range(0, len(cases), args.batch_size):
        rows = cases[ix:ix+args.batch_size]
        name = f"batch{ix//args.batch_size+1:04d}"
        folder = args.out / name
        (folder / "clips").mkdir(parents=True)
        (folder / "windows").mkdir()
        src = bytearray(SILENCE)
        for row in rows:
            path = args.manifest.parent / row["wav"]
            x = wav_read(path)
            row.update(batch=name, start=len(src)//2, end=(len(src)+len(x))//2, clips=[])
            src.extend(x)
            src.extend(SILENCE)
        src.extend(bytes(-len(src) % (STEP*2)))
        wav_write(folder / "play.wav", src)
        if args.recordings:
            wav_write(folder / "capture.wav", wav_read(args.recordings / name / "capture.wav"))
        else:
            transfer(folder, len(src)//2)
        raw = wav_read(folder / "capture.wav")
        identical = raw == src
        require(args.recordings or identical, f"{name}: digital loop corrupted")
        require(len(raw) == len(src), "align external recordings to play.wav first")
        batches.append(dict(batch=name, frames=len(src)//2, bit_exact=identical,
                            capture_pcm_sha256=hashlib.sha256(raw).hexdigest()))
        for row in rows:
            a,b = row["start"],row["end"]
            row["original"] = recognize(args.manifest.parent / row["wav"])
            win = folder / "windows" / (row["id"]+".wav")
            wav_write(win, raw[2*a:2*b])
            row["window"] = recognize(win)
            if row["id"] == args.mute:
                raw = raw[:2*a] + bytes(2*(b-a)) + raw[2*b:]
                wav_write(folder / "vad-input-muted.wav", raw)
        for k,(a,b) in enumerate(split(raw),1):
            clip = folder / "clips" / f"seg{k:04d}.wav"
            wav_write(clip, raw[2*a:2*b])
            segment = dict(start=a, end=b, wav=clip.relative_to(args.out).as_posix(), text=recognize(clip))
            hits = [r for r in rows if max(a,r["start"]) < min(b,r["end"])]
            if len(hits) > 1:
                write_json(folder / "alignment-error.json", dict(segment=segment, ids=[r["id"] for r in hits]))
                raise ValueError(f"{clip}: multiple source windows, review alignment before scoring")
            if not hits:
                extras.append(segment)
            else:
                hits[0]["clips"].append(segment)
        for row in rows:
            row["segmented"] = "".join(c["text"] for c in row["clips"])
    extra = sum(len(normalize(c["text"])) for c in extras)
    stats = {k:metrics(cases,k,extra if k=="segmented" else 0) for k in ("original","window","segmented")}
    with model.open("rb") as f:
        model_hash = hashlib.file_digest(f,"sha256").hexdigest()
    result = dict(transport="aligned external" if args.recordings else "ALSA file + FIFO",
                  mute_before_vad=args.mute, model_sha256=model_hash, sherpa=sherpa_onnx.__version__,
                  vad=webrtcvad.__version__, batches=batches, sample_rate=RATE,
                  clips=sum(len(r["clips"]) for r in cases)+len(extras),
                  missing=[r["id"] for r in cases if not r["clips"]],
                  split=[r["id"] for r in cases if len(r["clips"])>1],
                  extra_clips=extras, scores=stats)
    write_json(args.out / "details.json", cases)
    write_json(args.out / "summary.json", result)
    print(json.dumps(result,ensure_ascii=False,indent=2))


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("manifest", type=Path, help="JSONL with id, wav and ref, WAV paths relative to manifest")
    p.add_argument("model", type=Path, help="SenseVoice directory with model.int8.onnx and tokens.txt")
    p.add_argument("out", type=Path, help="new directory")
    p.add_argument("--batch-size", type=int, default=32)
    p.add_argument("--mute", help="negative control only: silence one ID before VAD")
    p.add_argument("--recordings", type=Path, help="read sample-aligned batchNNNN/capture.wav instead of FIFO")
    run(p.parse_args())
