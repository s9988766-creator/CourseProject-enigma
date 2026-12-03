"""重現 README 的兩次破解測試：直接執行 notebook 裡的模擬器與破解函式。

用法：pip install nltk && python test_cracker.py
"""
import json
import sys
import time
import types
from pathlib import Path

nb = json.loads((Path(__file__).parent / "HW5_Enigma.ipynb").read_text(encoding="utf-8"))
src = ["".join(c["source"]) for c in nb["cells"]]

mod = types.ModuleType("enigma_nb")
sys.modules[mod.__name__] = mod
g = mod.__dict__

# 匯入與常數（略過 ipywidgets），再依序執行模擬器、自我測試、語料、評分、破解函式
exec("import math, time, itertools, os\n"
     "from collections import Counter\n"
     "from dataclasses import dataclass\n"
     "ALPHABET =" + src[5].split("ALPHABET =")[1], g)
for i in (6, 8, 12, 14):
    exec(src[i], g)
exec(src[18].split("crack_input = widgets")[0], g)

plain = g["_REF_LET"][2_000_000:2_000_900]
trials = [(("II", "III", "I"), "QEV", "AT BS DE FG HI"),
          (("III", "I", "II"), "MCK", "QW ER TY UI OP AS")]

for order, pos, plug in trials:
    cipher = g["Enigma"](order, "B", "AAA", pos, plug).encipher(plain)
    t0 = time.time()
    candidates = g["phase1_search"](cipher, top_n=20, sample_chars=300, log=lambda s: None)
    best = max((g["hillclimb_plugboard"](c, cipher, max_pairs=8) for c in candidates),
               key=lambda c: c.score)
    out = g["Enigma"](best.rotors, best.reflector, best.rings,
                      best.positions, best.plugboard).decipher(cipher)
    acc = sum(a == b for a, b in zip(out, plain)) / len(plain)
    print(f"true  {order} {pos} [{plug}]")
    print(f"found {best.rotors} {best.positions} [{best.plugboard}]")
    print(f"letters correct {acc:.1%}  ({time.time() - t0:.0f}s)\n")
