export type MetricValue = string | number;

export type MetricSample = {
  value: MetricValue;
  timestamp: string;
  source?: string;
  unit?: string;
};

export type SleepSample = {
  start: string;
  end: string;
  source?: string;
  stage: string;
};

export type HealthExport = {
  schema_version?: string;
  date: string;
  exercise_time?: MetricSample[];
  steps?: MetricSample[];
  respiratory_rate?: MetricSample[];
  blood_oxygen?: MetricSample[];
  active_energy?: MetricSample[];
  heart_rate?: MetricSample[];
  resting_heart_rate?: MetricSample[];
  walking_heart_rate_average?: MetricSample[];
  hrv?: MetricSample[];
  sleep?: SleepSample[];
  wrist_temperature?: MetricSample[];
};

export const SIGNALS = [
  "exercise_time",
  "steps",
  "respiratory_rate",
  "blood_oxygen",
  "active_energy",
  "heart_rate",
  "resting_heart_rate",
  "walking_heart_rate_average",
  "hrv",
  "sleep",
  "wrist_temperature",
] as const;

export type SignalKey = (typeof SIGNALS)[number];

export const SIGNAL_LABELS: Record<SignalKey, string> = {
  exercise_time: "Ejercicio",
  steps: "Pasos",
  respiratory_rate: "Frecuencia respiratoria",
  blood_oxygen: "Oxígeno en sangre",
  active_energy: "Energía activa",
  heart_rate: "Frecuencia cardiaca",
  resting_heart_rate: "Pulso en reposo",
  walking_heart_rate_average: "Pulso caminando",
  hrv: "Variabilidad cardiaca (HRV)",
  sleep: "Sueño",
  wrist_temperature: "Temperatura de muñeca",
};

export type DailyAnalysis = {
  date: string;
  schemaVersion: string;
  availableSignals: SignalKey[];
  missingSignals: SignalKey[];
  latestTimestamp: string | null;
  sampleCount: number;
  sleep: {
    minutes: number | null;
    windowMinutes: number | null;
    efficiency: number | null;
    awakeMinutes: number;
    stages: Record<"core" | "rem" | "deep" | "awake" | "other", number>;
    segments: number;
  };
  heartRate: {
    average: number | null;
    minimum: number | null;
    maximum: number | null;
    samples: number[];
  };
  restingHeartRate: number | null;
  walkingHeartRate: number | null;
  hrv: number | null;
  respiratoryRate: number | null;
  bloodOxygen: number | null;
  wristTemperature: number | null;
  steps: number | null;
  activeEnergy: number | null;
  exerciseMinutes: number | null;
  recovery: ScoreResult;
  stress: ScoreResult;
  recommendation: Recommendation;
};

export type ScoreResult = {
  score: number | null;
  label: string;
  reason: string;
};

export type Recommendation = {
  eyebrow: string;
  headline: string;
  body: string;
  action: string;
  confidence: "baja" | "media" | "alta";
};

export type TrendPoint = {
  date: string;
  value: number | null;
  movingAverage7d: number | null;
};

export type Forecast = {
  key: "sleep" | "hrv" | "restingHeartRate";
  label: string;
  unit: string;
  requiredDays: number;
  observedDays: number;
  next7Days: number[] | null;
  direction: "sube" | "baja" | "estable" | "sin datos";
  confidence: "exploratoria" | "no disponible";
};

export type DataSource = {
  mode: "local" | "api" | "import" | "demo";
  label: string;
  files: number;
};

export type HealthDashboard = {
  source: DataSource;
  generatedAt: string;
  totalSignals: number;
  days: DailyAnalysis[];
  trends: {
    sleep: TrendPoint[];
    hrv: TrendPoint[];
    restingHeartRate: TrendPoint[];
    steps: TrendPoint[];
  };
  forecasts: Forecast[];
  modelRequirements: {
    movingAverage: number;
    recovery: number;
    stress: number;
    forecast: number;
  };
};

const MONTHS: Record<string, number> = {
  ene: 0,
  enero: 0,
  feb: 1,
  febrero: 1,
  mar: 2,
  marzo: 2,
  abr: 3,
  abril: 3,
  may: 4,
  mayo: 4,
  jun: 5,
  junio: 5,
  jul: 6,
  julio: 6,
  ago: 7,
  agosto: 7,
  sep: 8,
  sept: 8,
  septiembre: 8,
  oct: 9,
  octubre: 9,
  nov: 10,
  noviembre: 10,
  dic: 11,
  diciembre: 11,
};

export function parseHealthDate(value: string): Date | null {
  if (!value) return null;
  const iso = new Date(value);
  if (!Number.isNaN(iso.getTime())) return iso;

  const normalized = value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  const match = normalized.match(
    /^(\d{1,2})\s+([a-z]+)\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (!match) return null;
  const month = MONTHS[match[2]];
  if (month === undefined) return null;
  return new Date(
    Number(match[3]),
    month,
    Number(match[1]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6] ?? 0),
  );
}

function numericValues(samples: MetricSample[] | undefined): number[] {
  return (samples ?? [])
    .map((sample) => Number(sample.value))
    .filter((value) => Number.isFinite(value));
}

function average(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function sum(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((total, value) => total + value, 0);
}

function round(value: number | null, digits = 1): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function standardDeviation(values: number[]): number {
  if (values.length < 2) return 1;
  const mean = average(values) ?? 0;
  const variance =
    values.reduce((total, value) => total + (value - mean) ** 2, 0) /
    (values.length - 1);
  return Math.sqrt(variance) || 1;
}

function sleepSummary(samples: SleepSample[] | undefined): DailyAnalysis["sleep"] {
  const stages = { core: 0, rem: 0, deep: 0, awake: 0, other: 0 };
  let first: Date | null = null;
  let last: Date | null = null;

  for (const sample of samples ?? []) {
    const start = parseHealthDate(sample.start);
    const end = parseHealthDate(sample.end);
    if (!start || !end || end <= start) continue;
    const minutes = (end.getTime() - start.getTime()) / 60_000;
    const stage = sample.stage.toLowerCase();
    if (stage.includes("awake") || stage.includes("despierto")) stages.awake += minutes;
    else if (stage.includes("deep") || stage.includes("profundo")) stages.deep += minutes;
    else if (stage.includes("rem")) stages.rem += minutes;
    else if (stage.includes("core") || stage.includes("esencial")) stages.core += minutes;
    else if (!stage.includes("bed") && !stage.includes("cama")) stages.other += minutes;
    if (!first || start < first) first = start;
    if (!last || end > last) last = end;
  }

  const asleep = stages.core + stages.rem + stages.deep + stages.other;
  const windowMinutes = first && last ? (last.getTime() - first.getTime()) / 60_000 : null;
  return {
    minutes: asleep > 0 ? Math.round(asleep) : null,
    windowMinutes: round(windowMinutes, 0),
    efficiency:
      asleep > 0 && windowMinutes ? round((asleep / windowMinutes) * 100, 0) : null,
    awakeMinutes: Math.round(stages.awake),
    stages: {
      core: Math.round(stages.core),
      rem: Math.round(stages.rem),
      deep: Math.round(stages.deep),
      awake: Math.round(stages.awake),
      other: Math.round(stages.other),
    },
    segments: samples?.length ?? 0,
  };
}

function normalizeBloodOxygen(value: number | null): number | null {
  if (value === null) return null;
  return value <= 1.2 ? value * 100 : value;
}

function latestTimestamp(record: HealthExport): string | null {
  const candidates: string[] = [];
  for (const key of SIGNALS) {
    if (key === "sleep") {
      for (const sample of record.sleep ?? []) candidates.push(sample.end);
    } else {
      for (const sample of record[key] ?? []) candidates.push(sample.timestamp);
    }
  }
  return (
    candidates
      .map((raw) => ({ raw, date: parseHealthDate(raw) }))
      .filter((candidate): candidate is { raw: string; date: Date } => Boolean(candidate.date))
      .sort((a, b) => b.date.getTime() - a.date.getTime())[0]?.raw ?? null
  );
}

function baseAnalysis(record: HealthExport): DailyAnalysis {
  const availableSignals = SIGNALS.filter((key) => (record[key]?.length ?? 0) > 0);
  const heartRate = numericValues(record.heart_rate);
  const sleep = sleepSummary(record.sleep);
  const sampleCount = SIGNALS.reduce((count, key) => count + (record[key]?.length ?? 0), 0);

  return {
    date: record.date,
    schemaVersion: record.schema_version ?? "unknown",
    availableSignals,
    missingSignals: SIGNALS.filter((key) => !availableSignals.includes(key)),
    latestTimestamp: latestTimestamp(record),
    sampleCount,
    sleep,
    heartRate: {
      average: round(average(heartRate), 0),
      minimum: heartRate.length ? Math.min(...heartRate) : null,
      maximum: heartRate.length ? Math.max(...heartRate) : null,
      samples: heartRate,
    },
    restingHeartRate: round(average(numericValues(record.resting_heart_rate)), 0),
    walkingHeartRate: round(average(numericValues(record.walking_heart_rate_average)), 0),
    hrv: round(average(numericValues(record.hrv)), 0),
    respiratoryRate: round(average(numericValues(record.respiratory_rate)), 1),
    bloodOxygen: round(normalizeBloodOxygen(average(numericValues(record.blood_oxygen))), 1),
    wristTemperature: round(average(numericValues(record.wrist_temperature)), 2),
    steps: round(sum(numericValues(record.steps)), 0),
    activeEnergy: round(sum(numericValues(record.active_energy)), 0),
    exerciseMinutes: round(sum(numericValues(record.exercise_time)), 0),
    recovery: { score: null, label: "Sin calibrar", reason: "Falta una línea base personal." },
    stress: { score: null, label: "Sin estimar", reason: "Faltan HRV y pulso en reposo." },
    recommendation: {
      eyebrow: "La siguiente mejor decisión",
      headline: "Completa las señales antes de decidir tu intensidad.",
      body: "Una lectura aislada no permite separar fatiga, estrés y variación normal.",
      action: "Revisar después",
      confidence: "baja",
    },
  };
}

function baselineValues(
  days: DailyAnalysis[],
  index: number,
  getter: (day: DailyAnalysis) => number | null,
  count: number,
): number[] {
  return days
    .slice(Math.max(0, index - count), index)
    .map(getter)
    .filter((value): value is number => value !== null)
    .slice(-count);
}

function recoveryForDay(days: DailyAnalysis[], index: number): ScoreResult {
  const day = days[index];
  const hrvBaseline = baselineValues(days, index, (item) => item.hrv, 7);
  const rhrBaseline = baselineValues(days, index, (item) => item.restingHeartRate, 7);
  if (day.hrv === null || day.restingHeartRate === null || day.sleep.minutes === null) {
    return {
      score: null,
      label: "Sin calibrar",
      reason: "Necesita sueño, HRV y pulso en reposo del mismo día.",
    };
  }
  if (hrvBaseline.length < 7 || rhrBaseline.length < 7) {
    return {
      score: null,
      label: "Calibrando",
      reason: `Necesita 7 días previos completos; hay ${Math.min(hrvBaseline.length, rhrBaseline.length)}.`,
    };
  }

  const hrvZ = (day.hrv - (average(hrvBaseline) ?? day.hrv)) / standardDeviation(hrvBaseline);
  const rhrZ =
    (day.restingHeartRate - (average(rhrBaseline) ?? day.restingHeartRate)) /
    standardDeviation(rhrBaseline);
  const sleepScore = clamp((day.sleep.minutes / 480) * 100, 45, 105);
  const score = Math.round(
    clamp((50 + hrvZ * 15) * 0.4 + (50 - rhrZ * 15) * 0.3 + sleepScore * 0.3, 0, 100),
  );
  return {
    score,
    label: score >= 67 ? "Preparado" : score >= 40 ? "Mantener" : "Recuperar",
    reason: "Estimación experimental frente a tu línea base móvil de 7 días.",
  };
}

function stressForDay(days: DailyAnalysis[], index: number): ScoreResult {
  const day = days[index];
  const hrvBaseline = baselineValues(days, index, (item) => item.hrv, 14);
  const rhrBaseline = baselineValues(days, index, (item) => item.restingHeartRate, 14);
  if (day.hrv === null || day.restingHeartRate === null) {
    return {
      score: null,
      label: "Sin estimar",
      reason: "Necesita HRV y pulso en reposo; el pulso puntual no basta.",
    };
  }
  if (hrvBaseline.length < 14 || rhrBaseline.length < 14) {
    return {
      score: null,
      label: "Calibrando",
      reason: `Necesita 14 días previos completos; hay ${Math.min(hrvBaseline.length, rhrBaseline.length)}.`,
    };
  }
  const hrvZ = (day.hrv - (average(hrvBaseline) ?? day.hrv)) / standardDeviation(hrvBaseline);
  const rhrZ =
    (day.restingHeartRate - (average(rhrBaseline) ?? day.restingHeartRate)) /
    standardDeviation(rhrBaseline);
  const sleepDebt = day.sleep.minutes === null ? 0 : clamp((420 - day.sleep.minutes) / 120, -1, 1);
  const score = Math.round(clamp(50 - hrvZ * 14 + rhrZ * 14 + sleepDebt * 12, 0, 100));
  return {
    score,
    label: score >= 67 ? "Alto" : score >= 40 ? "Moderado" : "Bajo",
    reason: "Carga fisiológica estimada; no equivale a estrés psicológico ni a un diagnóstico.",
  };
}

function recommendationForDay(day: DailyAnalysis): Recommendation {
  if (day.availableSignals.length < 5 || day.recovery.score === null) {
    return {
      eyebrow: "La siguiente mejor decisión",
      headline: "Observa antes de exigirte.",
      body:
        day.sleep.minutes !== null
          ? `Dormiste ${formatDuration(day.sleep.minutes)}, pero faltan señales clave para estimar recuperación. Completa HRV y pulso en reposo antes de decidir la intensidad.`
          : "Todavía no hay una noche completa ni señales suficientes para estimar recuperación.",
      action: "Ver qué falta",
      confidence: "baja",
    };
  }
  if ((day.recovery.score ?? 0) < 40) {
    return {
      eyebrow: "La siguiente mejor decisión",
      headline: "Protege la recuperación hoy.",
      body: "Tu combinación de HRV, pulso en reposo y sueño está por debajo de tu línea base personal.",
      action: "Plan suave",
      confidence: "media",
    };
  }
  if ((day.recovery.score ?? 0) >= 67) {
    return {
      eyebrow: "La siguiente mejor decisión",
      headline: "Hoy admite una carga exigente.",
      body: "Las señales de recuperación están por encima de tu línea base reciente. Ajusta aún por sensaciones y contexto.",
      action: "Planificar carga",
      confidence: "media",
    };
  }
  return {
    eyebrow: "La siguiente mejor decisión",
    headline: "Mantén una carga normal y reevalúa.",
    body: "No hay una señal fuerte para apretar ni para frenar. Prioriza consistencia y comprueba cómo evoluciona el día.",
    action: "Mantener plan",
    confidence: "media",
  };
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remaining = Math.round(minutes % 60);
  return `${hours} h ${remaining.toString().padStart(2, "0")} min`;
}

function buildTrend(
  days: DailyAnalysis[],
  getter: (day: DailyAnalysis) => number | null,
): TrendPoint[] {
  return days.map((day, index) => {
    const values = days
      .slice(Math.max(0, index - 6), index + 1)
      .map(getter)
      .filter((value): value is number => value !== null);
    return {
      date: day.date,
      value: getter(day),
      movingAverage7d: values.length === 7 ? round(average(values), 1) : null,
    };
  });
}

function forecast(
  days: DailyAnalysis[],
  config: Pick<Forecast, "key" | "label" | "unit">,
  getter: (day: DailyAnalysis) => number | null,
): Forecast {
  const values = days.map(getter).filter((value): value is number => value !== null);
  const requiredDays = 14;
  if (values.length < requiredDays) {
    return {
      ...config,
      requiredDays,
      observedDays: values.length,
      next7Days: null,
      direction: "sin datos",
      confidence: "no disponible",
    };
  }
  const recent = values.slice(-28);
  const xMean = (recent.length - 1) / 2;
  const yMean = average(recent) ?? 0;
  const numerator = recent.reduce((total, value, index) => total + (index - xMean) * (value - yMean), 0);
  const denominator = recent.reduce((total, _value, index) => total + (index - xMean) ** 2, 0) || 1;
  const slope = numerator / denominator;
  const intercept = yMean - slope * xMean;
  const next7Days = Array.from({ length: 7 }, (_, offset) =>
    Math.round((intercept + slope * (recent.length + offset)) * 10) / 10,
  );
  const relativeSlope = Math.abs(yMean) > 0 ? slope / yMean : 0;
  return {
    ...config,
    requiredDays,
    observedDays: values.length,
    next7Days,
    direction: Math.abs(relativeSlope) < 0.005 ? "estable" : slope > 0 ? "sube" : "baja",
    confidence: "exploratoria",
  };
}

export function buildHealthDashboard(
  records: HealthExport[],
  source: Omit<DataSource, "files">,
): HealthDashboard {
  const unique = new Map<string, HealthExport>();
  for (const record of records) {
    if (record?.date) unique.set(record.date, record);
  }
  const sortedRecords = [...unique.values()].sort((a, b) => a.date.localeCompare(b.date));
  const days = sortedRecords.map(baseAnalysis);
  for (let index = 0; index < days.length; index += 1) {
    days[index].recovery = recoveryForDay(days, index);
    days[index].stress = stressForDay(days, index);
    days[index].recommendation = recommendationForDay(days[index]);
  }

  return {
    source: { ...source, files: records.length },
    generatedAt: new Date().toISOString(),
    totalSignals: SIGNALS.length,
    days,
    trends: {
      sleep: buildTrend(days, (day) => day.sleep.minutes),
      hrv: buildTrend(days, (day) => day.hrv),
      restingHeartRate: buildTrend(days, (day) => day.restingHeartRate),
      steps: buildTrend(days, (day) => day.steps),
    },
    forecasts: [
      forecast(days, { key: "sleep", label: "Sueño", unit: "min" }, (day) => day.sleep.minutes),
      forecast(days, { key: "hrv", label: "HRV", unit: "ms" }, (day) => day.hrv),
      forecast(
        days,
        { key: "restingHeartRate", label: "Pulso en reposo", unit: "lpm" },
        (day) => day.restingHeartRate,
      ),
    ],
    modelRequirements: { movingAverage: 7, recovery: 8, stress: 15, forecast: 14 },
  };
}

export function isHealthExport(value: unknown): value is HealthExport {
  return Boolean(
    value &&
      typeof value === "object" &&
      "date" in value &&
      typeof (value as { date?: unknown }).date === "string",
  );
}
