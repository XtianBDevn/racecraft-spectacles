# Racecraft HUD for Spectacles

A heads-up HYROX race timer for Snap Spectacles. It shows the current segment, a segment timer that turns amber and then red as you near and pass your target split, total race time, how far ahead or behind target pace you are, and what's next. When the race ends it saves your personal best on the glasses and can send your splits to the Racecraft backend.

Controls are hold-pinches, so nothing needs aiming mid-race:

| Gesture | Action |
|---|---|
| Hold a right-hand pinch | Start the race, then lap (next segment) |
| Hold a left-hand pinch | Pause or resume |
| Hold both pinches | Reset (when paused or finished) |
| Tap (Lens Studio preview only) | Start and lap |

A pinch only counts after it's held for 0.35 s, and laps less than 5 s apart are ignored, so arm swing while running doesn't skip segments. Both values can be changed in the Inspector.

## Files

- `Assets/Scripts/RaceData.ts`: the race model (16 HYROX segments, target splits, a pause-aware clock, formatting). It uses no Lens Studio APIs, so it is unit tested on its own (`tests/`) and can be reused in other TypeScript clients.
- `Assets/Scripts/RacecraftHUD.ts`: the Lens component that handles gestures, draws the HUD, stores the personal best and syncs splits.

## Run the tests

```sh
npx -p typescript tsc --target es2017 --module commonjs --strict --outDir tests/out tests/RaceData.test.ts Assets/Scripts/RaceData.ts
node tests/out/tests/RaceData.test.js
```

## Set it up in Lens Studio (about 15 minutes)

1. Install the latest Lens Studio 5 on your Mac. On the home screen, under Start New Project, choose **Spectacles**. The project comes with the Spectacles Interaction Kit already set up.
2. Copy both `.ts` files into the project's `Assets/Scripts` folder (drag them into the Asset Browser). Open **Window > TypeScript Status** and check that there are no errors.
3. In the Scene Hierarchy, create an empty Scene Object named `RacecraftHUD` as a **child of the Camera Object**, and set its position to about `x 0, y -8, z -60`. That places the HUD slightly below your line of sight, so it follows your head without blocking the course.
4. Add five **Text** objects under it (+ > Text) and name them `Segment`, `Timer`, `Total`, `Delta` and `Next`. Suggested layout, from top to bottom:
   - `Segment`: size 24, y 7
   - `Timer`: size 64, y 0 (the big one)
   - `Total` and `Delta`: size 28, y -7, side by side (x -6 and x 6)
   - `Next`: size 22, y -12
   Use a bold, high-contrast font with a light drop shadow or outline so it stays readable outdoors.
5. Select `RacecraftHUD`, click **Add Component > Script**, and choose `RacecraftHUD`. Drag each Text object into its matching field, and set **Target Minutes** to your goal time.
6. Click into the Preview panel and tap to start and lap. Check the colors and the "Next" line.
7. Pair your Spectacles in Lens Studio and send the Lens to the device. Hold a right pinch to start.

## Sync splits to Racecraft (optional)

Set **Sync Url** to an HTTPS endpoint. When the race ends, the Lens posts:

```json
{
  "source": "spectacles",
  "race": "hyrox",
  "targetSeconds": 5400,
  "totalSeconds": 5312.4,
  "splits": [{ "name": "Run 1", "seconds": 288.1, "targetSeconds": 300.6 }]
}
```

A small Next.js route on Vercel that saves this to Postgres is enough, and it ties the glasses into the same backend as the phone and Watch apps. Check the Spectacles docs for any network-permission setting your Lens Studio version needs. If the request fails, the Lens logs it and tries again at the next finish.

## Record the demo

- Use Spectacles' built-in capture to record a short workout: a 1 km run, a station, and a lap pinch in between.
- Keep the clip to 30-45 seconds and show the timer turning amber and then red, plus the "Next" line changing.
- Add the clip to christianbryantrva.com and link it in the Snap application.

## Ideas for v2

- Pull target splits from the athlete's Racecraft profile instead of one target time.
- A Doubles and Relay mode with a handoff pinch.
- Station rep counters (wall balls, burpees) using hand tracking.
- Heart rate from the Apple Watch, via the phone.
