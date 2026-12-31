# CubeLab

A static, browser-based 3D Rubik's Cube playground built with HTML, CSS, JavaScript and Three.js.

## Features
- Interactive 3D 3×3 cube with smooth, queued animations
- Drag a row or column of the cube to turn it (it follows your finger and snaps to the nearest quarter turn; a quick flick turns it too)
- Drag the background to orbit (with inertia), pinch or scroll to zoom
- Face move buttons and keyboard notation (`R U L D F B`; Shift = inverse; `2` repeats the last turn; Backspace = undo)
- Scramble, move history (R R merges into R2), undo and reset
- Timer starts on your first move after a scramble and stops automatically when the cube is solved; best time is stored locally

## Run locally
The project uses JavaScript modules, so serve the folder with a static server:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Publish with GitHub Pages
Upload the `cubelab` folder to your Pages repository (or to its own repo), then enable Pages from the `main` branch.

## Roadmap
A solver (Kociemba two-phase or a beginner step-by-step method) is not yet included.
