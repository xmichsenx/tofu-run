# Tofu vs. the Chef

[Wersja polska](README.pl.md)

A 3D browser game built with Three.js and Vite. You are a block of tofu running down a cutting board while a chef throws slashes at you. Reach the chef before less than 10% of you is left. Every hit really slices the tofu, and what remains keeps running.

Everything is generated in code: models, textures, sound effects and music.

## Run it

    npm install
    npm run dev      # http://localhost:5188
    npm run build    # production build in dist/ (needs an HTTP server)
    npm test         # physics and slicing tests

You need a browser with WebGL 2.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Dodge | ← → or A / D | drag sideways |
| Jump | ↑, W or Space | swipe up |
| Flatten | ↓ or S | swipe down |
| Pause | Esc or P | |
| Sound on/off | M | speaker button |

The game is in English by default. Switch to Polish in the top right corner.

## Domain Expansion

Halfway down the board the chef expands their domain, a nod to *Jujutsu Kaisen*. After a short scene the kitchen goes dark, the chef turns into a demon and the slashes come much faster. The domain shatters if you survive the stretch, which is marked in red on the progress bar.

It is optional. Turn it on or off on the title screen, in the pause menu or on the end screen. The browser remembers your choice. Turning it off while the domain is active ends it right away.

## Deployment

Every push to `main` runs the tests and the build (`.github/workflows/pages.yml`). If the repository is public and its Pages source is set to GitHub Actions, the workflow also publishes the game to GitHub Pages.

## Where things are

- `src/main.js`: game loop, camera and run state. `LEN` is the board length, `V0` and `V1` set the running speed.
- `src/game/slashes.js`: slash visuals and attack patterns (see below)
- `src/game/jelly.js`: tofu material, face, controls and cutting pieces off
- `src/physics/slicer.js`: slices a mesh with a plane, caps the cut and measures volume
- `src/physics/softbody.js`: soft body (XPBD, neo-Hookean). `mu` is stiffness, `damp` is wobble damping.
- `src/world/`: kitchen, chef and textures, including their Domain Expansion look
- `src/cutscenes.js`: intro, Domain Expansion, defeat and victory
- `src/audio.js`: synthesized sound and music
- `src/i18n.js`: English and Polish text
- `test/bot.js`, `test/sheet.js`: a bot that plays the game and a frame contact sheet, both for the browser console in dev mode

## Adding an attack pattern

A pattern is a function in `W` (normal run) or `DW` (Domain Expansion) that returns a list of slashes. The fields are documented above `W` in `src/game/slashes.js`.

1. Add the function to `W`, then put its name in one or more phases in `PH`. Patterns in `DW` are picked up automatically.
2. If the pattern leaves a single safe gap, wrap the list in `plan(gapX, slashes)`. The next wave is then placed relative to that gap.
3. Check that it can be dodged. Start a run in dev mode and enter this in the browser console:

       (await import('/test/bot.js')).bot()

`DOMAIN` in the same file sets where Domain Expansion starts and ends, and how fast it is.
