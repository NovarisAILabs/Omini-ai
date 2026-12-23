#!/usr/bin/env python3
"""Run the repository-owned Blender pipeline against an untrusted GLB file."""
from __future__ import annotations
import argparse, json, os, shutil, struct, subprocess, sys, tempfile
from pathlib import Path

MAX_GLB_BYTES = 250 * 1024 * 1024
GLB_MAGIC = 0x46546C67

def validate_glb(path: Path) -> dict[str, int]:
    if path.suffix.lower() != ".glb" or not path.is_file():
        raise ValueError("Input must be an existing .glb file.")
    size = path.stat().st_size
    if size < 20 or size > MAX_GLB_BYTES:
        raise ValueError("GLB must be between 20 bytes and 250 MiB.")
    with path.open("rb") as stream:
        header = stream.read(12)
    magic, version, declared_length = struct.unpack("<III", header)
    if magic != GLB_MAGIC or version != 2 or declared_length != size:
        raise ValueError("Input is not a structurally valid GLB 2.0 file.")
    return {"bytes": size, "version": version}

def process(input_path: Path, output_path: Path, blender: str, timeout: int) -> dict:
    source = input_path.resolve(strict=True)
    destination = output_path.resolve()
    if source == destination:
        raise ValueError("Input and output paths must be different.")
    if destination.suffix.lower() != ".glb":
        raise ValueError("Output path must end in .glb.")
    validate_glb(source)
    executable = shutil.which(blender)
    if not executable:
        raise RuntimeError(f"Blender executable not found: {blender}")
    script = Path(__file__).with_name("blender_process.py").resolve(strict=True)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="omini-blender-") as temporary:
        staged_output = Path(temporary) / "processed.glb"
        command = [executable, "--background", "--factory-startup", "--python", str(script),
                   "--", "--input", str(source), "--output", str(staged_output)]
        env = {k: v for k, v in os.environ.items()
               if k in {"PATH", "HOME", "TMPDIR", "TEMP", "TMP", "LANG", "LC_ALL"}}
        result = subprocess.run(command, cwd=temporary, env=env, capture_output=True,
                                 text=True, timeout=timeout, check=False)
        if result.returncode != 0:
            raise RuntimeError("Blender processing failed. " +
                               (result.stderr[-4000:] or result.stdout[-4000:]))
        validate_glb(staged_output)
        os.replace(staged_output, destination)
    return {"ok": True, "input": str(source), "output": str(destination),
            "outputBytes": destination.stat().st_size,
            "blenderOutput": result.stdout[-1000:] if result.stdout else ""}

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--blender", default="blender")
    parser.add_argument("--timeout", type=int, default=300)
    args = parser.parse_args()
    if not 10 <= args.timeout <= 1800:
        parser.error("--timeout must be between 10 and 1800 seconds.")
    try:
        print(json.dumps(process(args.input, args.output, args.blender, args.timeout)))
        return 0
    except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired) as error:
        print(json.dumps({"ok": False, "error": str(error)}), file=sys.stderr)
        return 1

if __name__ == "__main__":
    raise SystemExit(main())
