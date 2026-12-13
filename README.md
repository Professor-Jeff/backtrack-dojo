# Backtrack Dojo

An in-browser practice board for COMP 220. A robot vacuum cleans a walled
room by **depth-first search with backtracking** (the algorithm of HW4), and
the student carries out the search by hand: move the robot to a neighbouring
square that has not been cleaned (the call goes deeper), and when there is
none, step it back to the square it came from (the call returns). The page
simulates the search alongside them and refuses illegal moves, so **any valid
depth-first order is accepted**. **Submit** produces one link that records the
room and every step (including refused moves) with timing; opening it plays
the work back.

Same conventions as the KS Dojo and MST Dojo: state in the URL hash, sealed
links, exam / per-student modes, saved work in Canvas iframes, Test me, demo
links, instructor key (`scc_key` slot). `dojo-core.js` is copied unchanged
from the KS Dojo.

## Rules (judged on the board as it stands, never against a key)

- Moves are up, down, left, right only (4 neighbours; HW4 itself used 8).
- **move to `v`** (`p`): `v` is open, next to the robot, and not yet cleaned.
- **step back** (`f`): the robot's square has no uncleaned open neighbour; the
  robot returns to the square below it on the call stack. Clicking that square
  in the room, or the button on the top row of the call stack, does it. The
  search is over when the robot has unwound all the way back to the start
  square and nothing around it is left to clean; there is no "finish" button
  (practice stops there by itself; exam mode gives no sign).
- Refused moves bounce with a one-line reason and are logged by kind:
  `early` (stepped back too soon), `notparent`, `revisit`, `far`, `diag`,
  `wall`, `over`. Undo and Start over are allowed and logged.
- A full run is `2(k - 1)` steps for `k` reachable squares (out and back). Squares walled off
  from the start are never cleaned (Show answer shades them, practice only).

## Two modes

- **Strict (practice):** a step the search would not take is refused with a
  reason and, on practice seeds, a hint. The call stack is shown.
- **Free (exam links `lock=1` / `per=1`, and a self-test until it ends):** the
  page says nothing and lets wrong steps happen, as long as the robot could
  physically make them; walls, jumps and diagonals are still refused. The
  call stack, the trail and the "on the stack" colouring are hidden, and
  nothing tells the student the search is over: a run counts as finished
  only if it ends with the robot unwound back to the start square. Replay marks
  each wrong step as a mistake: `early` (stepped back while an uncleaned
  neighbour remained), `revisit` (drove onto a cleaned square that is not
  the one it came from; it goes on the stack again), `notover` (ended the
  search before the first call had returned). Playback and the instructor
  view always show the stack and flag the mistakes.
- **Score** (`BT.analyze`): share of the reachable squares cleaned, times
  directness (`2(k - 1) / steps` when the run took more steps than a correct
  search); a run ended before the robot had unwound back to the start square
  (`notover`) is further scaled by `steps / 2(k - 1)`. The start square is
  outlined in purple in every mode. Mistakes are also counted by kind, in total and "still in force"
  (not undone).
- **Hints open to everyone, exam included:** the prompt uses the class
  vocabulary (vertex, connected, breadcrumbs, unwind), and **Show as graph**
  draws a vertex on every open square and an edge between neighbours.
- Step times are recorded to a tenth of a second.

## Links

| Purpose | Link |
| --- | --- |
| Practice | `…/backtrack-dojo/` |
| Exam, same room for everyone | `…/#s=F26-BT-1&n=5&lock=1` |
| Exam, a different room per student | `…/#s=F26-BT-1&n=5&lock=1&per=1` |
| Instructor-written room | `…/#g=soox.oxoo.ooox.xooo&lock=1&s=F26-BT-EX` |
| Demo (practice seed) | `…/#demo=1&s=abcdef&n=5` |

Parameters: `v` version (1), `s` seed, `n` squares per side (4–8, default 5),
`g` explicit room (rows joined by `.`; `o` floor, `x` wall, `s` start),
`lock=1`, `per=1` (random code `r`), `test=1`, `t0`, `name`, `a` step log,
`p=1` playback, `at`, `z` seal; demo links carry `dz`. Never use a
six-character lowercase seed for an exam.

**Step log** (`a`): `<seconds since previous>[x]<op><cell>` joined by `_`;
ops `p` move, `f` step back, `r` start over, `u` undo, `e` end self-test;
cells are numbered row by row (`row * n + column`); squares are shown as
column letter + row number (B3).

## Not done yet

- Batch grader (`grade.html`) and Canvas bookmarklet. `BT.analyze(link)` in
  `bt-core.js` already returns everything a grader needs (score, refused moves
  by kind, timing, seal, built-in-run match, timing spread).
- Drag and drop (clicks and arrow keys only).

Changing `bt-core.js` or `dojo-core.js` can change how submitted links replay
or seal: keep the rules, encoding and seal stable, or bump `v`.
