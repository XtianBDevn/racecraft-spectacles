import { HYROX_SEGMENTS, RaceClock, formatTime, formatDelta, targetSplits } from "../Assets/Scripts/RaceData";

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error("FAIL - " + msg);
  console.log("ok - " + msg);
};

const t = targetSplits(HYROX_SEGMENTS, 5400);
assert(Math.abs(t.reduce((a, b) => a + b, 0) - 5400) < 1e-6, "target splits add up to the target time");

const c = new RaceClock(HYROX_SEGMENTS, 5400);
c.start(100);
assert(c.current().name === "Run 1", "race starts on Run 1");
c.lap(300);
assert(c.current().name === "SkiErg" && c.splits[0].seconds === 200, "a lap records the split and advances");
c.togglePause(400);
c.togglePause(460);
assert(c.totalElapsed(500) === 340, "paused time is left out of the total");
assert(c.segmentElapsed(500) === 140, "paused time is left out of the segment");
let now = 500;
for (let i = 1; i < 16; i++) { now += 300; c.lap(now); }
assert(c.state === "finished" && c.splits.length === 16, "race finishes after 16 segments");
assert(c.totalElapsed(now + 999) === c.totalElapsed(now), "clock stops when finished");
assert(formatTime(3725) === "1:02:05" && formatTime(75.4) === "1:15", "formatTime");
assert(formatDelta(-12) === "-0:12" && formatDelta(65) === "+1:05", "formatDelta");
c.reset();
assert(c.state === "ready" && c.splits.length === 0, "reset clears the race");
