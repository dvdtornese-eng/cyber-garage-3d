"""Esegue gli strumenti delle skill `blender-*` con il modulo Python `bpy`, senza il programma Blender.

Scritto per Cyber Garage: sostituisce il lanciatore originale della skill `blender-core` e ne mantiene i comandi.
Esegue solo gli script presenti in `.claude/skills/blender-*/scripts/`. Serve `pip install bpy` (Blender 5.2 o 5.3).

  python3 .claude/skills/blender-core/scripts/run_in_blender.py --list
  python3 .claude/skills/blender-core/scripts/run_in_blender.py --blend a.blend --tool qa_check -- --profile game

Uscita: 0 riuscito, 1 errore di esecuzione, 2 comando sbagliato, 3 controllo non superato con `--require-pass`.
"""

import argparse
import contextlib
import io
import json
import pathlib
import runpy
import sys

SKILLS = pathlib.Path(__file__).resolve().parents[2]
MARK = "@@JSON@@"


def tools():
    found = SKILLS.glob("blender-*/scripts/*.py")
    return {p.stem: p for p in sorted(found) if not p.stem.startswith("_") and p != pathlib.Path(__file__).resolve()}


def main():
    split = sys.argv.index("--") if "--" in sys.argv else len(sys.argv)
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0], allow_abbrev=False)
    p.add_argument("--list", action="store_true", help="elenca gli strumenti")
    p.add_argument("--tool", choices=tools(), metavar="NOME")
    scene = p.add_mutually_exclusive_group()
    scene.add_argument("--blend", help="file .blend da aprire")
    scene.add_argument("--empty", action="store_true", help="scena vuota, senza cubo, camera e luce")
    p.add_argument("--require-pass", action="store_true", help="esce con 3 se il controllo non è superato")
    args = p.parse_args(sys.argv[1:split])
    if args.list or not args.tool:
        for name, path in tools().items():
            print(f"{name:22} {path.parents[1].name}")
        return 0 if args.list else 2

    import bpy

    if args.blend:
        bpy.ops.wm.open_mainfile(filepath=str(pathlib.Path(args.blend).resolve()))
    else:
        bpy.ops.wm.read_factory_settings(use_empty=args.empty)

    script = tools()[args.tool]
    sys.path.insert(0, str(script.parent))
    sys.argv = [str(script), "--", *sys.argv[split + 1 :]]
    output, code = io.StringIO(), 0
    try:
        with contextlib.redirect_stdout(output):
            runpy.run_path(str(script), run_name="__main__")
    except SystemExit as stop:
        code = stop.code if isinstance(stop.code, int) else int(stop.code is not None)
    results = [json.loads(line[len(MARK) :]) for line in output.getvalue().splitlines() if line.startswith(MARK)]
    if not results:
        print(output.getvalue()[-2000:], file=sys.stderr)
        return code or 1
    print(json.dumps(results[-1], ensure_ascii=False, indent=1))
    if code == 0 and args.require_pass and results[-1].get("pass") is not True:
        return 3
    return code


if __name__ == "__main__":
    sys.exit(main())
