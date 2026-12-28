# XIFAN — Neon City Open World 🌆🚗

An original, high-end **browser open-world game** built with Three.js. Explore Neon City — drive, walk, take jobs, collect cash, dodge traffic and outrun the police. No downloads, no installs: just open the link and play.

> Original game inspired by the open-world genre. All code, city, names and assets are original — no GTA assets or code.

## ▶ Play
Open the live Vercel link, tap **PLAY**, and you're in.

## Features
- 🏙️ **Immersive 3D city** — procedural buildings with lit windows, neon signs, parks, ponds, street lights, trees, mountains, fog
- 🚗 **Drive + walk** — enter/exit your car, arcade physics, boost, handbrake, 3 cameras (chase / far / hood)
- 🚦 **Living world** — AI traffic that brakes for you, pedestrians who flee, police chases
- ⭐ **Wanted system** — hit-and-runs raise your stars; lose the cops to cool down, get busted if you stop
- 💼 **Missions** — taxi runs, package deliveries, street sprints, cash drops with timers & payouts (press **M**)
- 💵 **Pickups** — cash, health and armour scattered around the city
- 🗺️ **Live minimap** — heading-up radar with roads, traffic, police, pickups and mission marker
- 🌅 **Day/night cycle** — sunrise, dusk, night stars, headlights, lit windows
- 🌧️ **Weather** — toggle rain with fog (press **R**)
- 🧭 **Gyroscope steering** — tilt your phone to steer (permission button in menu/settings)
- 📱 **Touch controls** — on-screen pedals, steering, car/horn/camera buttons
- ⚙️ **Full settings** — quality, FOV, sensitivity, traffic & pedestrian density, time of day, gyro, sound, shadows, rain, minimap
- 🔊 **Synth sound** — engine, horn, sirens, cash and mission jingles via WebAudio (no audio files)
- ❤️ HUD — health, armour, money, speedometer, clock, wanted stars

## Controls
| Key | Action |
|---|---|
| WASD / Arrows | Move / drive |
| Shift | Sprint / boost |
| Space | Handbrake |
| F | Enter / exit car |
| C | Camera |
| H | Horn |
| M | New mission |
| N | Day / night |
| R | Rain |
| P / Esc | Pause |
| Mouse drag | Look around |

Mobile: touch pedals + tilt steering.

## Tech
- Three.js (CDN) + vanilla JS, HTML, CSS — zero build step
- Static site, deployed on Vercel (free Hobby plan)
- Procedural everything: city, textures, sounds — no external assets

## Run locally
```bash
cd xifan-game
python3 -m http.server 8000
# open http://localhost:8000
```

## Honest limits
This is a browser game built in a single session — it's a fun, polished open-world sandbox, not a AAA title like GTA V. Expect a stylised low-poly city, simple AI and arcade physics rather than photoreal graphics, story campaigns or multiplayer.
