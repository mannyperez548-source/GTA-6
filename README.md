# City Driver – 3D open-world prototype

Endless procedurally generated city, walkable character, enterable/drivable cars, full PS5 DualSense support (Web Gamepad API) plus keyboard/mouse.

## Controls
| Action | DualSense | Keyboard |
|---|---|---|
| Move | Left stick | WASD |
| Camera | Right stick | Mouse drag |
| Enter/exit car | Triangle | F |
| Jump | Cross | Space |
| Sprint | R1 | Shift |
| Gas / brake | R2 / L2 | W / S |
| Handbrake | Circle | Space |

## Run locally
`python3 -m http.server 8000` then open http://localhost:8000 (ES modules need a server, not file://).

## Deploy to GitHub Pages
1. Create a repo and push these files to `main`.
2. Settings > Pages > Source: **GitHub Actions** (the included workflow deploys automatically).
   Alternatively choose "Deploy from a branch" > main > / (root).

## Deploy to Render
1. Push to GitHub.
2. Render dashboard > New > **Static Site** > select repo.
3. Build command: leave empty. Publish directory: `.`
   (Or use New > Blueprint, which reads `render.yaml`.)

Three.js loads from the jsDelivr CDN, so there is no build step.
