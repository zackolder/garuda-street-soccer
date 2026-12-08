# Garuda Street Soccer

[![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/zackolder/garuda-street-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/zackolder/garuda-street-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Garuda Street Soccer is an original retro 16-bit pixel-art 5v5 arcade soccer game pitting Garuda Street (red) against Komodo FC (blue) at Jakarta Arena in a fast-paced 2-minute match surrounded by animated pixel spectators. Pass, slide tackle, sprint with managed stamina, and fire rising shots—or jump into Penalty Kicks—with full teammate and opponent AI and procedural WebAudio stadium sound.

## Controls

- **WASD / Arrow Keys**: Move the active player (or aim in Penalty Kicks)
- **X**: Pass to the best-positioned teammate, or **Slide Tackle** when defending (or **Click** a teammate to pass / switch)
- **Space**: Shoot (hold briefly to charge power and loft)
- **Shift**: Sprint (drains stamina, recovers when jogging or standing)
- **E / Tab**: Switch to the teammate closest to the ball when defending
- **M**: Toggle sound

## Run it

Serve `game/` locally with Node 22+:

```bash
node serve.ts
```

Then open `http://localhost:8080` in a desktop browser. Everything runs offline from static files under `game/`.

Built for [make.fun](https://make.fun/bounty/best-soccer-game-20261207-1600).
