"""Build a self-contained npm tarball using only verified CLI downloads."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
import tempfile
import urllib.request

SRC = Path(__file__).resolve().parent
ROOT = SRC.parent
# Pages builds from a versioned snapshot and local public archives only.
PAGES = os.getenv("SANDBOX_PAGES_DOWNLOADS")
OUTPUT = Path(PAGES) if PAGES else ROOT / "dist/npm"
NOTICES = (SRC if PAGES else ROOT / "internal/imagepull") / "THIRD_PARTY_NOTICES.txt"
BASE = "https://ai-12345678.github.io/sandbox/downloads/"
TARGETS = {"darwin-arm64", "linux-amd64", "linux-arm64"}


def stage_binaries(stage):
    seen = set()
    for line in (SRC / "SHA256SUMS.txt").read_text().splitlines():
        digest, name = line.split()
        match = re.fullmatch(r"sandbox-([a-z]+-[a-z0-9]+)-[0-9a-f]+\.tar\.gz", name)
        if not match or match[1] not in TARGETS - seen:
            raise ValueError(f"Unexpected archive: {name}")
        target = match[1]
        seen.add(target)
        print(f"Verifying {name}", flush=True)
        local = PAGES or os.getenv("NPM_ARCHIVE_DIR")
        if local:
            data = (Path(local) / name).read_bytes()
        else:
            with urllib.request.urlopen(BASE + name, timeout=90) as response:
                data = response.read(64 * 1024 * 1024)
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f"SHA-256 mismatch: {name}")
        archive = stage.parent / name
        archive.write_bytes(data)
        dest = stage / "native" / target / "sandbox"
        dest.parent.mkdir(parents=True)
        with tarfile.open(archive, "r:gz") as tar:
            member = tar.getmember("sandbox")
            if not member.isfile() or not 0 < member.size < 100 * 1024 * 1024:
                raise ValueError(f"Invalid executable: {name}")
            with tar.extractfile(member) as src, dest.open("wb") as out:
                shutil.copyfileobj(src, out)
        dest.chmod(0o755)
    if seen != TARGETS:
        raise ValueError(f"Missing binaries: {TARGETS - seen}")


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUTPUT) as tmp:
        stage = Path(tmp) / "package"
        (stage / "bin").mkdir(parents=True)
        for name in ["package.json", "README.md", "bin/sandbox"]:
            shutil.copyfile(SRC / name, stage / name)
        (stage / "bin/sandbox").chmod(0o755)
        shutil.copyfile(NOTICES, stage / "THIRD_PARTY_NOTICES.txt")
        stage_binaries(stage)
        manifest = json.loads((stage / "package.json").read_text())
        if manifest.get("private") is not True:
            raise ValueError("Direct-download packages must be private")
        version = manifest["version"]
        if not re.fullmatch(r"[0-9]+[.][0-9]+[.][0-9]+", version) or (PAGES and version != SRC.name):
            raise ValueError("Unexpected npm package version")
        result = subprocess.check_output(
            ["npm", "pack", "--ignore-scripts", "--json"], cwd=stage, text=True)
        packed = stage / json.loads(result)[0]["filename"]
        dest = OUTPUT / f"sandbox-{manifest['version']}.tgz"
        digest = hashlib.sha256(packed.read_bytes()).hexdigest()
        packed.replace(dest)
        line = f"{digest}  {dest.name}\n"
        dest.with_suffix(".tgz.sha256").write_text(line)
        if not PAGES:
            recipe = OUTPUT / "pages" / version
            (recipe / "bin").mkdir(parents=True, exist_ok=True)
            for name in ["package.json", "README.md", "bin/sandbox",
                         "THIRD_PARTY_NOTICES.txt"]:
                shutil.copyfile(stage / name, recipe / name)
            for name in ["pack.py", "SHA256SUMS.txt"]:
                shutil.copyfile(SRC / name, recipe / name)
        print(dest)
        print(line, end="")


if __name__ == "__main__":
    main()
