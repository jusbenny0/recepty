import { findStepTimer, type TimerRecord } from "../src/lib/timers-store";

function assertEqual<T>(actual: T, expected: T, message: string) {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`);
  }
  console.log(`✓ ${message}`);
}

const sourceKey = "step-0-0";
const done: TimerRecord = {
  id: "old", recipeId: 1, label: "Krok 1", endsAt: 1, pausedRemaining: null,
  doneAck: true, createdAt: 1, sourceKey,
};
const restarted: TimerRecord = {
  id: "new", recipeId: 1, label: "Krok 1", endsAt: 10_000, pausedRemaining: null,
  doneAck: false, createdAt: 2, sourceKey,
};
const unrelated: TimerRecord = { ...restarted, id: "other", sourceKey: "step-1-0" };

assertEqual(
  findStepTimer([done, restarted, unrelated], sourceKey),
  restarted,
  "restart of same step displays the active timer while old completion remains pending",
);
assertEqual(findStepTimer([done, unrelated], sourceKey), undefined, "completed timer stays out of step controls");
const paused = { ...restarted, id: "paused", pausedRemaining: 3_000 };
assertEqual(findStepTimer([done, paused], sourceKey), paused, "paused timer remains displayed");
