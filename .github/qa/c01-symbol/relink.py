import shlex, subprocess, sys
from pathlib import Path
link = Path(sys.argv[1])
args = shlex.split(link.read_text())
if (not args or Path(args[0]).name not in ('em++', 'emcc') or
    args.count('-o') != 1 or args[args.index('-o')+1] != 'web/lifelens_core.js' or
    '--emit-symbol-map' in args or any(s in args for s in (';', '&&', '||', '|'))):
    raise SystemExit('NO_ATTRIBUTION: unexpected CMake link command')
# Exactly one flag added; output path and all input objects/link order unchanged.
subprocess.run(args + ['--emit-symbol-map'], cwd='build-web', check=True)
