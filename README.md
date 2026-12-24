# Marble Corners

An original three.js browser puzzle. Balls roll as soon as a level opens. Set blocks in their path to steer them into goals before time runs out. A block is a cube with a corner path cut through it: a ball entering either open side leaves by the other, a quarter turn left or right. The two solid sides reflect the ball. Either way the block is then used up. Every floor square is split into two triangles, and the one you tap is where the block's solid corner goes. Blocks are unlimited, and tapping a block removes it. Goals have three walls and a hole, and only take a ball through the open side.

    npm run dev      # http://localhost:5180
    npm test         # rules, plus a solver that proves every level can be won
    npm run build    # static site in dist/

## Levels: `src/levels/levels.json`

Positions are `[column, row]` from the top left. Directions are `U R D L`. Colours are `amber azure rose`.

- `map` tiles: `.` floor, `#` stone, `~` water, `0`-`3` stone turn (open up+right, right+down, down+left, left+up), `^ > v <` arrow, `*` weathercock
- `balls`: `at`, `dir`, optional `color`
- `goals`: `at`, `open` (the side a ball must enter from), optional `color`, `turn` (steps per quarter turn), `sinks` (once full it goes down and other balls roll across; without it a full goal closes and reflects them)
- `wells`: linked pairs of positions. `dyes`: `at`, `color`
- `time`: limit in steps

The easiest way to edit levels is the designer at http://localhost:5180/admin.html while `npm run dev` is running. It checks that a level can be won, play tests it, and saves to this file. The last 30 versions are kept in `level-backups/`. The designer is not part of the built game.

`npm run levels -- "Moat" "Echo"` replaces the named levels with new generated ones. `npm run levels -- --all` replaces the whole set.

`src/sim.js` holds the rules, `src/view.js` the 3D scene, `src/main.js` the controls and screens, `src/solve.js` the solver.

## The game around the levels

- Stars: each level has three, for getting every ball home, for using par blocks or fewer, and for rolling a ball through the gem. Par is the fewest blocks that win and take the gem, so one run can earn all three. They can also be earned on separate tries. Stars unlock looks, and coins buy others. Looks never change the rules.
- `src/items.js`: looks, prices and the five worlds. `src/save.js`: progress, coins, awards, daily goals and streaks, all kept in this browser's local storage.
- `src/extras.js` works out par and the gem's place from a level. `npm run extras` stores the answers in `src/levels/extras.json`. Run it after changing levels. Until then the game works them out as the level opens.
- `npm run pool` rebuilds `src/levels/pool.json`, the boards for Rush and the daily puzzle.
- `src/coach.worker.js`: live hints, solved from the position on the board.
- `src/sound.js`: music and effects, made as they play. There are no audio files.

## Playing on a phone

`npm run phone` builds a finished copy into `dist-phone` and serves it to the local Wi-Fi on port 5190. Open `http://<this laptop's Wi-Fi address>:5190/` on the phone. This copy never reloads by itself. To bring it up to date, run `npm run phone:build` and refresh the phone. The level designer is not part of it.

## Publishing and play statistics

    npm run pages:build    # the public copy, in docs/, for GitHub Pages (main branch, /docs folder)

Only that build sends play statistics (`src/track.js`), to the server in `../marble-corners-stats`. The dev server, play tests and the phone copy send nothing. `STATS_URL=... npm run pages:build` points it at another server, and `STATS_URL= npm run pages:build` turns it off.

**Live game:** https://vinayakj009.github.io/marble-corners/ · **All games:** https://vinayakj009.github.io/
