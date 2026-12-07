# Trident — a three-axis two-phase Rubik's Cube solver

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/alpha-hit/trident-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/alpha-hit/trident-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

Entry for make.fun's **“Build the best Rubik's Cube solver, 6 December 2026”** bounty
($150 in USDC): [bounty page](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206).

Trident solves a scrambled 3×3 cube in 16–21 moves. It is a Kociemba
two-phase solver with three ideas stacked on top of the plain first-solution
search:

1. **It keeps searching after its first solution.** A plain two-phase solver
   stops at the first solution it finds (usually 21–22 moves). Trident keeps
   going until a fixed node budget is spent, and keeps the shortest solution
   it finds.
2. **It solves every cube six times.** Three axes (U/D, F/B, R/L as the
   phase-2 axis) × the cube and its inverse — the inverse has the same
   optimal length but two-phase usually finds a different length for it, so
   it is a free second chance. The shortest of the six wins.
3. **It budgets in nodes, never in seconds.** The search stops after a fixed
   number of nodes, so two runs on the same set produce byte-identical
   solutions — the grader runs every entry twice and the outputs must match.

## How it works

Phase 1 turns the cube into the subgroup H = ⟨U, D, R², L², F², B²⟩ (all
corners and edges oriented, the four middle-slice edges back in their slice);
phase 2 solves inside H. Both phases are iterative-deepening searches guided
by pruning tables that the program builds itself at start-up by breadth-first
search — nothing is shipped as data, so the whole repository stays far under
the 1 MiB limit.

Coordinates (all computed from the cube, all move tables generated at run
time):

- corner orientation 3⁷ = 2187, edge orientation 2¹¹ = 2048
- slice edges FR/FL/BL/BR: 11,880 (which four slots they occupy × their order)
- phase-2 corner permutation 20,160, edge permutation 20,160, plus the two
  1,320 halves merged into the edge coordinate

Pruning tables: slice×twist, slice×flip, and the two phase-2 tables
(slice × corner-permutation × parity, slice × edge-permutation × parity).

## Results (practice set, 10 cubes, par 14–16)

| | |
|---|---|
| Solved | **10 / 10** |
| Solution lengths | 19, 20, 20, 19, 19, 19, 20, 19, 20, **16** |
| Practice score | **700,906 / 1,000,000** (house baseline ≈ 565,000) |
| Wall time, whole set | ≈ 15 s locally (budget ≈ ⅓ of the 60 s limit) |

Every solution is verified against an independent cube model before it is
counted, and the full set was run twice with byte-identical output.

## Running it

The grader runs `node /bot/main.ts` (Node 22, no install step, no network).
It reads `$MAKEFUN_INPUT_DIR/<id>/cube.txt` (a 54-letter facelet string in
Kociemba order, faces U R F D L B) and writes
`$MAKEFUN_OUTPUT_DIR/<id>/solution.txt` (moves separated by spaces, e.g.
`R2 U2 F2 L2 D2 F2 L R' F2 U R' B' F' L U' R2`).

Locally:

```sh
node main.ts            # reads ./input, writes ./output
node test/solver.test.mjs   # 20 random 16–18 move scrambles, all must solve
```

## Files

- `main.ts` — entrypoint: reads the cubes, solves them, writes the solutions
- `solver.mjs` — the two-phase search, tables, and the six-view driver
- `cube.mjs` — the cube model (cubie permutations, orientations, rotations)
- `test/solver.test.mjs` — random-scramble test harness

## License

MIT — see [LICENSE](LICENSE).
