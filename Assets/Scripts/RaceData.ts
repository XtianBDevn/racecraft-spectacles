/**
 * Racecraft Spectacles HUD: race model.
 *
 * Pure TypeScript with no Lens Studio APIs, so the race logic can be unit
 * tested outside Lens Studio and reused in other TypeScript clients.
 */

export type SegmentKind = "run" | "station";

export interface Segment {
  name: string;
  kind: SegmentKind;
  /** Relative share of total race time, used to build target splits. */
  weight: number;
}

/**
 * The 16 segments of a HYROX race: 8 x 1 km runs, each followed by a station.
 * Transition (Roxzone) time is counted in the segment it happens in.
 * Weights are rough defaults for an intermediate athlete; tune them per user.
 */
export const HYROX_SEGMENTS: Segment[] = [
  { name: "Run 1", kind: "run", weight: 5.5 },
  { name: "SkiErg", kind: "station", weight: 6.5 },
  { name: "Run 2", kind: "run", weight: 5.5 },
  { name: "Sled Push", kind: "station", weight: 5.0 },
  { name: "Run 3", kind: "run", weight: 5.5 },
  { name: "Sled Pull", kind: "station", weight: 6.5 },
  { name: "Run 4", kind: "run", weight: 5.5 },
  { name: "Burpee Broad Jumps", kind: "station", weight: 6.5 },
  { name: "Run 5", kind: "run", weight: 5.5 },
  { name: "Row", kind: "station", weight: 7.0 },
  { name: "Run 6", kind: "run", weight: 5.5 },
  { name: "Farmers Carry", kind: "station", weight: 3.0 },
  { name: "Run 7", kind: "run", weight: 5.5 },
  { name: "Sandbag Lunges", kind: "station", weight: 6.5 },
  { name: "Run 8", kind: "run", weight: 5.5 },
  { name: "Wall Balls", kind: "station", weight: 8.0 },
];

export type RaceState = "ready" | "running" | "paused" | "finished";

export interface SplitResult {
  name: string;
  seconds: number;
  targetSeconds: number;
}

/** Splits a target finish time into per-segment targets, in proportion to weight. */
export function targetSplits(segments: Segment[], targetTotalSeconds: number): number[] {
  const totalWeight = segments.reduce((sum, s) => sum + s.weight, 0);
  return segments.map((s) => (s.weight / totalWeight) * targetTotalSeconds);
}

/**
 * Race clock driven by an injected time source (seconds), so it works with
 * Lens Studio's getTime() on device and with a fake clock in tests.
 */
export class RaceClock {
  readonly segments: Segment[];
  readonly targets: number[];

  state: RaceState = "ready";
  index = 0;
  splits: SplitResult[] = [];

  private raceStart = 0;
  private segmentStart = 0;
  private pausedAt = 0;

  constructor(segments: Segment[], targetTotalSeconds: number) {
    this.segments = segments;
    this.targets = targetSplits(segments, targetTotalSeconds);
  }

  start(now: number): void {
    if (this.state !== "ready") return;
    this.raceStart = now;
    this.segmentStart = now;
    this.state = "running";
  }

  /** Ends the current segment and moves to the next one. Finishes after the last. */
  lap(now: number): void {
    if (this.state !== "running") return;
    this.splits.push({
      name: this.segments[this.index].name,
      seconds: now - this.segmentStart,
      targetSeconds: this.targets[this.index],
    });
    this.segmentStart = now;
    this.index++;
    if (this.index >= this.segments.length) {
      this.index = this.segments.length - 1;
      this.state = "finished";
      this.pausedAt = now;
    }
  }

  togglePause(now: number): void {
    if (this.state === "running") {
      this.state = "paused";
      this.pausedAt = now;
    } else if (this.state === "paused") {
      const pausedFor = now - this.pausedAt;
      this.raceStart += pausedFor;
      this.segmentStart += pausedFor;
      this.state = "running";
    }
  }

  reset(): void {
    this.state = "ready";
    this.index = 0;
    this.splits = [];
  }

  /** Time used for "now" while the clock is frozen (paused or finished). */
  private effectiveNow(now: number): number {
    return this.state === "paused" || this.state === "finished" ? this.pausedAt : now;
  }

  segmentElapsed(now: number): number {
    if (this.state === "ready") return 0;
    if (this.state === "finished") return 0;
    return this.effectiveNow(now) - this.segmentStart;
  }

  totalElapsed(now: number): number {
    if (this.state === "ready") return 0;
    return this.effectiveNow(now) - this.raceStart;
  }

  /**
   * Seconds ahead (negative) or behind (positive) the target pace, counting
   * finished segments plus the target time already used in the current one.
   */
  delta(now: number): number {
    const done = this.splits.reduce((sum, s) => sum + (s.seconds - s.targetSeconds), 0);
    if (this.state !== "running" && this.state !== "paused") return done;
    const current = this.segmentElapsed(now) - this.targets[this.index];
    // Only count the current segment once it is over target, so the delta
    // doesn't swing early in every segment.
    return done + Math.max(0, current);
  }

  current(): Segment {
    return this.segments[this.index];
  }

  next(): Segment | null {
    return this.index + 1 < this.segments.length ? this.segments[this.index + 1] : null;
  }
}

/** 75.4 -> "1:15", 3725 -> "1:02:05" */
export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => (n < 10 ? "0" + n : "" + n);
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** -12 -> "-0:12", 65 -> "+1:05" */
export function formatDelta(seconds: number): string {
  const sign = seconds < 0 ? "-" : "+";
  return sign + formatTime(Math.abs(seconds));
}
