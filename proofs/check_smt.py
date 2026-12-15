#!/usr/bin/env python3
"""Check named integer-theory proof obligations using the Z3 shared library."""
from ctypes import CDLL, c_char_p, c_void_p
from ctypes.util import find_library

path = find_library("z3")
if path is None:
    raise SystemExit("Z3 shared library not found. On Debian/Ubuntu install libz3-4.")
lib = CDLL(path)
for name, args, result in (
    ("Z3_mk_config", [], c_void_p),
    ("Z3_mk_context", [c_void_p], c_void_p),
    ("Z3_del_config", [c_void_p], None),
    ("Z3_del_context", [c_void_p], None),
    ("Z3_eval_smtlib2_string", [c_void_p, c_char_p], c_char_p),
):
    f = getattr(lib, name)
    f.argtypes, f.restype = args, result

OBLIGATIONS = [
    ("max fold preserves domination of old witnesses", "x old new",
     "(<= x old)", "(<= x (ite (>= old new) old new))"),
    ("max fold dominates the new witness", "old new", "true",
     "(<= new (ite (>= old new) old new))"),
    ("max fold retains an actual witness", "old new", "true",
     "(or (= old (ite (>= old new) old new)) (= new (ite (>= old new) old new)))"),
    ("overlap implies crossing the prefix maximum", "s e S E maximum",
     "(and (<= s S) (< s e) (< S E) (<= e maximum) (< (ite (>= s S) s S) (ite (<= e E) e E)))",
     "(< S maximum)"),
    ("crossing implies overlap with the actual maximum witness", "s S E maximum",
     "(and (<= s S) (< S E) (< S maximum))",
     "(< (ite (>= s S) s S) (ite (<= maximum E) maximum E))"),
    ("touching half-open intervals do not overlap", "s S E",
     "(and (< s S) (< S E))", "(not (< (ite (>= s S) s S) (ite (<= S E) S E)))"),
    ("earliest times remain a lower bound after a dependency", "s e d next pathnext",
     "(and (>= s e) (> d 0) (>= next (+ s d)) (= pathnext (+ e d)))",
     "(>= next pathnext)"),
    ("strict progress of finish times on precedence edges", "start finish successorFinish duration",
     "(and (<= finish start) (> duration 0) (= successorFinish (+ start duration)))",
     "(< finish successorFinish)"),
    ("schedule ends and accumulated durations are safe integers", "n start dur end total",
     "(and (<= 1 n) (<= n 1000) (<= 0 start) (<= start 1000000000) "
     "(<= 1 dur) (<= dur 1000000000) (= end (+ start dur)) (<= 0 total) (<= total 1000000000000))",
     "(and (<= end 9007199254740991) (<= (+ total dur) 9007199254740991))"),
]

for name, variables, assumption, guarantee in OBLIGATIONS:
    config = lib.Z3_mk_config()
    ctx = lib.Z3_mk_context(config)
    lib.Z3_del_config(config)
    try:
        declarations = "".join("(declare-const " + x + " Int)" for x in variables.split())
        script = declarations + "(assert " + assumption + ")(assert (not " + guarantee + "))(check-sat)"
        out = lib.Z3_eval_smtlib2_string(ctx, script.encode()).decode().strip()
        if out != "unsat":
            raise SystemExit(f"FAIL: {name}: {out}")
        print(f"UNSAT: {name}")
    finally:
        lib.Z3_del_context(ctx)

print(f"{len(OBLIGATIONS)} negated obligations are unsatisfiable.")
