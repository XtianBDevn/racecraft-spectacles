/**
 * Racecraft Spectacles HUD: a heads-up HYROX race timer.
 *
 * Controls (no buttons to aim at mid-race):
 *   Right hand, hold a pinch  -> start the race, then lap (next segment)
 *   Left hand, hold a pinch   -> pause / resume
 *   Both hands, hold a pinch  -> reset (only when paused or finished)
 * A hold (default 0.35 s) is required so arm swing while running doesn't
 * trigger a lap, and laps closer than minLapSeconds apart are ignored.
 * In the Lens Studio preview, a tap starts the race and laps.
 */

import { HYROX_SEGMENTS, RaceClock, formatDelta, formatTime } from "./RaceData";

const GREEN = new vec4(0.2, 0.9, 0.45, 1);
const RED = new vec4(1, 0.35, 0.3, 1);
const AMBER = new vec4(1, 0.75, 0.2, 1);
const WHITE = new vec4(1, 1, 1, 1);

@component
export class RacecraftHUD extends BaseScriptComponent {
  @input
  @hint("Segment name and position, e.g. RUN 3 · 5/16")
  segmentText: Text;

  @input
  @hint("Large timer for the current segment")
  timerText: Text;

  @input
  @hint("Total race time")
  totalText: Text;

  @input
  @hint("Ahead (green) or behind (red) target pace")
  deltaText: Text;

  @input
  @hint("Next segment, or status and help text")
  nextText: Text;

  @input
  @hint("Target finish time in minutes")
  targetMinutes: number = 90;

  @input
  @hint("How long a pinch must be held to count, in seconds")
  holdSeconds: number = 0.35;

  @input
  @hint("Ignore laps closer together than this, in seconds")
  minLapSeconds: number = 5;

  @input
  @hint("Optional HTTPS endpoint that receives the splits as JSON when the race ends")
  @allowUndefined
  syncUrl: string = "";

  private clock: RaceClock;
  private lastLapAt = -1000;
  private rightDownAt = -1;
  private leftDownAt = -1;
  private rightHeld = false;
  private leftHeld = false;
  private resultsSent = false;
  private store = global.persistentStorageSystem.store;
  private readonly pbKey = "racecraft_pb_seconds";

  onAwake(): void {
    this.clock = new RaceClock(HYROX_SEGMENTS, this.targetMinutes * 60);
    this.setupGestures();
    this.createEvent("TapEvent").bind(() => this.onPrimary());
    this.createEvent("UpdateEvent").bind(() => this.render());
    this.render();
  }

  // ---------- Input ----------

  private setupGestures(): void {
    let gestures: GestureModule;
    try {
      gestures = require("LensStudio:GestureModule") as GestureModule;
    } catch (e) {
      print("Racecraft: Gesture Module not available (editor preview?). Tap to lap.");
      return;
    }

    const right = GestureModule.HandType.Right;
    const left = GestureModule.HandType.Left;

    gestures.getPinchDownEvent(right).add(() => {
      this.rightDownAt = getTime();
      this.rightHeld = false;
    });
    gestures.getPinchUpEvent(right).add(() => {
      this.rightDownAt = -1;
      this.rightHeld = false;
    });
    gestures.getPinchDownEvent(left).add(() => {
      this.leftDownAt = getTime();
      this.leftHeld = false;
    });
    gestures.getPinchUpEvent(left).add(() => {
      this.leftDownAt = -1;
      this.leftHeld = false;
    });
  }

  /** Called every frame: fires an action once a pinch has been held long enough. */
  private checkHolds(now: number): void {
    const rightReady = this.rightDownAt >= 0 && now - this.rightDownAt >= this.holdSeconds;
    const leftReady = this.leftDownAt >= 0 && now - this.leftDownAt >= this.holdSeconds;

    if (rightReady && leftReady && !(this.rightHeld && this.leftHeld)) {
      this.rightHeld = this.leftHeld = true;
      this.onReset();
      return;
    }
    if (rightReady && !this.rightHeld && this.leftDownAt < 0) {
      this.rightHeld = true;
      this.onPrimary();
    }
    if (leftReady && !this.leftHeld && this.rightDownAt < 0) {
      this.leftHeld = true;
      this.clock.togglePause(now);
    }
  }

  private onPrimary(): void {
    const now = getTime();
    if (this.clock.state === "ready") {
      this.clock.start(now);
      this.lastLapAt = now;
      return;
    }
    if (this.clock.state !== "running") return;
    if (now - this.lastLapAt < this.minLapSeconds) return;
    this.lastLapAt = now;
    this.clock.lap(now);
    if (this.clock.state === "finished") this.onFinish(now);
  }

  private onReset(): void {
    if (this.clock.state === "paused" || this.clock.state === "finished") {
      this.clock.reset();
      this.resultsSent = false;
    }
  }

  // ---------- Finish: personal best and cloud sync ----------

  private onFinish(now: number): void {
    const total = this.clock.totalElapsed(now);
    const pb = this.store.has(this.pbKey) ? this.store.getFloat(this.pbKey) : 0;
    if (pb === 0 || total < pb) this.store.putFloat(this.pbKey, total);

    print("Racecraft splits: " + JSON.stringify(this.clock.splits));
    this.sendResults(total);
  }

  private async sendResults(totalSeconds: number): Promise<void> {
    if (!this.syncUrl || this.resultsSent) return;
    this.resultsSent = true;
    try {
      const internet = require("LensStudio:InternetModule") as InternetModule;
      const body = JSON.stringify({
        source: "spectacles",
        race: "hyrox",
        targetSeconds: this.targetMinutes * 60,
        totalSeconds,
        splits: this.clock.splits,
      });
      const response = await internet.fetch(
        new Request(this.syncUrl, {
          method: "POST",
          body,
          headers: { "Content-Type": "application/json" },
        })
      );
      print("Racecraft sync: HTTP " + response.status);
    } catch (e) {
      print("Racecraft sync failed: " + e);
      this.resultsSent = false;
    }
  }

  // ---------- Rendering ----------

  private render(): void {
    const now = getTime();
    this.checkHolds(now);
    const c = this.clock;
    const count = c.segments.length;

    if (c.state === "ready") {
      this.segmentText.text = "RACECRAFT · HYROX";
      this.timerText.text = "0:00";
      this.timerText.textFill.color = WHITE;
      this.totalText.text = "Target " + formatTime(this.targetMinutes * 60);
      this.deltaText.text = "";
      this.nextText.text = "Hold right pinch to start";
      return;
    }

    if (c.state === "finished") {
      const total = c.totalElapsed(now);
      const pb = this.store.has(this.pbKey) ? this.store.getFloat(this.pbKey) : total;
      this.segmentText.text = "FINISHED";
      this.timerText.text = formatTime(total);
      this.timerText.textFill.color = WHITE;
      this.totalText.text = "PB " + formatTime(pb);
      this.setDelta(c.delta(now));
      this.nextText.text = total <= pb + 0.5 ? "New personal best!" : "Hold both pinches to reset";
      return;
    }

    const seg = c.current();
    const elapsed = c.segmentElapsed(now);
    const target = c.targets[c.index];

    this.segmentText.text = seg.name.toUpperCase() + " · " + (c.index + 1) + "/" + count;
    this.timerText.text = formatTime(elapsed);
    // White on pace, amber in the last 15% of the target, red once over it.
    this.timerText.textFill.color =
      elapsed > target ? RED : elapsed > target * 0.85 ? AMBER : WHITE;
    this.totalText.text = formatTime(c.totalElapsed(now));
    this.setDelta(c.delta(now));

    if (c.state === "paused") {
      this.nextText.text = "PAUSED · hold left pinch to resume";
    } else {
      const next = c.next();
      this.nextText.text = next ? "Next: " + next.name : "Final segment!";
    }
  }

  private setDelta(seconds: number): void {
    this.deltaText.text = formatDelta(seconds);
    this.deltaText.textFill.color = seconds <= 0 ? GREEN : RED;
  }
}
