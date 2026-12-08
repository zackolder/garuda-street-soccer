# Garuda Street Soccer

[![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/zackolder/garuda-street-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/zackolder/garuda-street-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Garuda Street Soccer is an original retro 16-bit pixel-art 5v5 arcade soccer game pitting Garuda Street (red) against Komodo FC (blue) at Jakarta Arena in a fast-paced 2-minute match surrounded by animated pixel spectators. Pass, slide tackle, sprint with managed stamina, and fire rising shots—or jump into Penalty Kicks—with full teammate and opponent AI and procedural WebAudio stadium sound.

## Controls

- **WASD / Arrow Keys**: Move active player, aim shots, and **bend curve** while your shot is in flight (or aim in Penalty Kicks)
- **Space (hold & release)**: Charge shot power bar above your player and release to shoot (press near a high ball for contextual **Bicycle Kick** or **Diving Header**)
- **X**: Smart locked **Pass** to the aim-aligned teammate (**Shift + X** for **Through Pass**, hold **X** briefly for **Lob Pass**; or **Click** a teammate)
- **Z / C**: High-risk **Slide Tackle** (steals the ball on hit; brief fallen recovery if you miss)
- **Shift**: Sprint (drains stamina, recovers when jogging or standing)
- **E / Tab**: Switch to the nearest defender
- **M**: Toggle sound

## Run it

Serve `game/` locally with Node 22+:

```bash
node serve.ts
```

Then open `http://localhost:8080` in a desktop browser. Everything runs offline from static files under `game/`.

Built for [make.fun](https://make.fun/bounty/best-soccer-game-20261207-1600).
