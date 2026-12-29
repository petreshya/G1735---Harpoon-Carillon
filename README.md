# G1735 - Harpoon Carillon

An easy-play 2D browser game with pastel sky artwork, friendly bell sequences, and accessible controls.

## Play

Open `index.html` in a modern browser, or serve the project locally:

```powershell
python -m http.server 4173
```

Visit `http://localhost:4173`.

Use `?level=2` to open Level 2 directly:

```text
http://localhost:4173/index.html?level=2
```

## Controls

| Action | Mouse or tap | Keyboard |
| --- | --- | --- |
| Select bell | Click or tap bell 1, 3, or 5 | `1`, `3`, `5` |
| Fire harpoon | Harpoon button | `Space` |
| Reel tether | Reel button | -- |
| Pause or resume | Pause button | `P` |
| Mute or unmute | Sound button | `M` |
| Restart level | Restart button | `R` |
| Continue victory | Next button or Play Again | `Space` |

## Levels

- **Level 1:** `1 → 3 → 5`
- **Level 2:** `3 → 1 → 5`

Both levels include clear target highlights, live progress, retry feedback, procedural bell audio, and animated acoustic gates.

## Features

- Responsive HTML5 canvas and pastel cartoon UI
- Drifting clouds, flying whales, floating docks, and level-specific lantern scenery
- Mouse, touch, and keyboard bell selection
- Winch-tether harpoon launch, strike, and reel animation
- Procedural Web Audio bell tones, wrong-note feedback, victory chord, and mute control
- Level tutorial, progress HUD, wrong-bell retry prompts, restart support, and final victory screen
- Mobile and landscape layouts

## Project structure

```text
assets/
  art/
  audio/
  ui/
src/
  app.js        # UI controls and screen flow
  audio.js      # Procedural Web Audio
  levels.js     # Level and bell configuration
  script.js     # Canvas renderer and game state
tests/
docs/
tools/
index.html
styles.css
```

## Verification

Run the repository smoke test:

```powershell
node tests/smoke-test.js
```

No build step or package installation is required.

## License

License not specified.
