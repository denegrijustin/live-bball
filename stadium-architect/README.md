# Stadium Architect

A browser game about designing stadiums. You shape the seating bowl, zone the district around it, and pick technology from today through 2055. Every seat is scored live on Design, Comfort, Sightlines and Entertainment. You can then walk the district, fly a drone over it, or sit in any seat to see its view.

All teams, cities and venues in the game are fictional.

- The design, data model, scoring formulas and roadmap are in [docs/DESIGN.md](docs/DESIGN.md).
- Built with React 19, Vite, TypeScript, react-three-fiber/drei and Zustand.
- It is an installable PWA.

## Run

```bash
npm install
```

```bash
npm run dev
```

## Test and build

```bash
npm test
```

```bash
npm run build
```

`npm test` runs the pure engine unit tests with Vitest. `npm run build` type-checks the code, then writes the static site to `dist/`.

## Deploy (Cloudflare Pages)

In the Pages project settings, use:
- **Root directory:** `stadium-architect`
- **Build command:** `npm run build`
- **Output directory:** `dist`

To deploy from your own machine instead:

```bash
npx wrangler pages deploy dist --project-name stadium-architect
```

`public/_headers` sets caching rules for the hashed assets and the service worker.

## Controls

| Where | Controls |
|---|---|
| Orbit | Drag to orbit, scroll or pinch to zoom, click a seat to inspect it |
| Sit Here | Drag to look; ▲/▼ moves rows, ◀/▶ moves sections |
| Explore | WASD or arrows (or the joystick) to move, drag to look, Shift to run, E to enter or leave at a gate; in Drone mode, R/F to climb and descend |
| Global | Ctrl+Z to undo, Ctrl+Shift+Z or Ctrl+Y to redo |
