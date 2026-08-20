import assert from "node:assert/strict";
import test from "node:test";
import {
  buildHealthDashboard,
  parseHealthDate,
  type HealthExport,
} from "../app/lib/health.ts";

function dayRecord(day: number): HealthExport {
  const date = `2026-01-${day.toString().padStart(2, "0")}`;
  const previous = new Date(`${date}T00:00:00Z`);
  previous.setUTCDate(previous.getUTCDate() - 1);
  const previousDate = previous.toISOString().slice(0, 10);
  return {
    schema_version: "1",
    date,
    sleep: [
      {
        start: `${previousDate}T23:00:00Z`,
        end: `${date}T07:00:00Z`,
        stage: "Core",
      },
    ],
    heart_rate: [{ value: 70 + (day % 3), timestamp: `${date}T08:00:00Z`, unit: "bpm" }],
    resting_heart_rate: [{ value: 59 - day * 0.05, timestamp: `${date}T08:05:00Z`, unit: "bpm" }],
    hrv: [{ value: 48 + day * 0.4, timestamp: `${date}T08:05:00Z`, unit: "ms" }],
    steps: [{ value: 6000 + day * 100, timestamp: `${date}T20:00:00Z`, unit: "steps" }],
    exercise_time: [],
    respiratory_rate: [],
    blood_oxygen: [],
    active_energy: [],
    walking_heart_rate_average: [],
    wrist_temperature: [],
  };
}

test("parses Spanish Health timestamps", () => {
  const parsed = parseHealthDate("20 ago 2026, 0:22");
  assert.ok(parsed);
  assert.equal(parsed.getFullYear(), 2026);
  assert.equal(parsed.getMonth(), 7);
  assert.equal(parsed.getDate(), 20);
  assert.equal(parsed.getMinutes(), 22);
});

test("keeps recovery and stress unavailable without personal baselines", () => {
  const dashboard = buildHealthDashboard([dayRecord(1)], {
    mode: "demo",
    label: "Test",
  });
  const day = dashboard.days[0];
  assert.equal(day.sleep.minutes, 480);
  assert.equal(day.recovery.score, null);
  assert.equal(day.stress.score, null);
  assert.equal(dashboard.forecasts[0].next7Days, null);
});

test("activates moving averages and experimental models after enough history", () => {
  const records = Array.from({ length: 16 }, (_, index) => dayRecord(index + 1));
  const dashboard = buildHealthDashboard(records, {
    mode: "demo",
    label: "Test",
  });
  const latest = dashboard.days.at(-1);
  assert.ok(latest);
  assert.equal(typeof latest.recovery.score, "number");
  assert.equal(typeof latest.stress.score, "number");
  assert.equal(typeof dashboard.trends.sleep.at(-1)?.movingAverage7d, "number");
  assert.ok(dashboard.forecasts.every((forecast) => forecast.next7Days?.length === 7));
});
