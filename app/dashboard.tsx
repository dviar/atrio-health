"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  SIGNALS,
  SIGNAL_LABELS,
  buildHealthDashboard,
  formatDuration,
  isHealthExport,
  parseHealthDate,
  type DailyAnalysis,
  type HealthDashboard,
  type HealthExport,
  type TrendPoint,
} from "./lib/health";

type LoadState = "loading" | "ready" | "error";

async function fetchHealthDashboard(): Promise<HealthDashboard> {
  const response = await fetch("/api/health", { cache: "no-store" });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const details = payload as { hint?: string; message?: string };
    throw new Error(details.hint ?? details.message ?? "No se pudieron leer los datos");
  }
  return payload as HealthDashboard;
}

function formatDate(date: string, long = false) {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: long ? "long" : "short",
    year: long ? "numeric" : undefined,
  }).format(new Date(`${date}T12:00:00`));
}

function formatClock(timestamp: string | null) {
  const parsed = timestamp ? parseHealthDate(timestamp) : null;
  return parsed
    ? new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(parsed)
    : "—";
}

function metricValue(value: number | null, unit: string) {
  return value === null ? <span className="missing-value">—</span> : <>{value.toLocaleString("es-ES")} <small>{unit}</small></>;
}

function TrendChart({ points, label, unit }: { points: TrendPoint[]; label: string; unit: string }) {
  const values = points.flatMap((point) =>
    [point.value, point.movingAverage7d].filter((value): value is number => value !== null),
  );
  if (points.length < 2 || values.length < 2) {
    return (
      <div className="chart-empty">
        <span>{Math.min(points.length, 7)} / 7</span>
        <p>La media móvil aparecerá al reunir siete días.</p>
      </div>
    );
  }
  const width = 720;
  const height = 220;
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const range = maximum - minimum || 1;
  const x = (index: number) => 12 + (index / Math.max(points.length - 1, 1)) * (width - 24);
  const y = (value: number) => height - 18 - ((value - minimum) / range) * (height - 42);
  const linePath = points
    .map((point, index) => (point.value === null ? null : `${index === 0 ? "M" : "L"}${x(index)},${y(point.value)}`))
    .filter(Boolean)
    .join(" ");
  const movingPath = points
    .map((point, index) =>
      point.movingAverage7d === null ? null : `${movingPathStarted(points, index) ? "L" : "M"}${x(index)},${y(point.movingAverage7d)}`,
    )
    .filter(Boolean)
    .join(" ");

  return (
    <figure className="trend-chart">
      <figcaption className="sr-only">{label}, valores diarios y media móvil de 7 días en {unit}</figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Tendencia de ${label}`}>
        <line className="chart-rule" x1="12" x2={width - 12} y1={height - 18} y2={height - 18} />
        <path className="daily-line" d={linePath} />
        {movingPath && <path className="average-line" d={movingPath} />}
        {points.map((point, index) =>
          point.value === null ? null : <circle key={point.date} cx={x(index)} cy={y(point.value)} r="4" />,
        )}
      </svg>
      <div className="chart-legend">
        <span><i className="legend-daily" /> Diario</span>
        <span><i className="legend-average" /> Media 7 d</span>
        <strong>{minimum.toFixed(0)}–{maximum.toFixed(0)} {unit}</strong>
      </div>
    </figure>
  );
}

function movingPathStarted(points: TrendPoint[], currentIndex: number) {
  return points.slice(0, currentIndex).some((point) => point.movingAverage7d !== null);
}

function SleepMetric({ day }: { day: DailyAnalysis }) {
  const stages = [
    { name: "Esencial", minutes: day.sleep.stages.core, color: "stage-core" },
    { name: "REM", minutes: day.sleep.stages.rem, color: "stage-rem" },
    { name: "Profundo", minutes: day.sleep.stages.deep, color: "stage-deep" },
    { name: "Despierto", minutes: day.sleep.stages.awake, color: "stage-awake" },
  ].filter((stage) => stage.minutes > 0);

  return (
    <article className="metric metric-featured">
      <header>
        <p>Sueño</p>
        <span className={`metric-state ${day.sleep.minutes ? "good" : ""}`}>
          {day.sleep.segments ? `${day.sleep.segments} segmentos` : "Sin datos"}
        </span>
      </header>
      <div className="metric-value">
        {day.sleep.minutes === null ? <span className="missing-value">—</span> : formatDuration(day.sleep.minutes)}
      </div>
      <p className="metric-caption">
        {day.sleep.windowMinutes
          ? `Ventana de ${formatDuration(day.sleep.windowMinutes)} · ${day.sleep.awakeMinutes} min despierto · ${day.sleep.efficiency}% eficiencia`
          : "Aún no hay una noche completa en el archivo."}
      </p>
      {stages.length > 0 && (
        <>
          <div className="sleep-bar" aria-label="Distribución de fases de sueño">
            {stages.map((stage) => (
              <span
                className={stage.color}
                key={stage.name}
                style={{ flexGrow: stage.minutes }}
                title={`${stage.name}: ${stage.minutes} min`}
              />
            ))}
          </div>
          <div className="stage-legend">
            {stages.map((stage) => (
              <span key={stage.name}><i className={stage.color} aria-hidden="true" /> {stage.name} {stage.minutes}m</span>
            ))}
          </div>
        </>
      )}
    </article>
  );
}

export default function Dashboard() {
  const [dashboard, setDashboard] = useState<HealthDashboard | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [selectedDate, setSelectedDate] = useState<string>("");

  const load = useCallback(async () => {
    setState("loading");
    try {
      const payload = await fetchHealthDashboard();
      setDashboard(payload);
      const latest = payload.days.at(-1)?.date ?? "";
      setSelectedDate(latest);
      setState("ready");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudieron leer los datos");
      setState("error");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchHealthDashboard()
      .then((payload) => {
        if (cancelled) return;
        setDashboard(payload);
        setSelectedDate(payload.days.at(-1)?.date ?? "");
        setState("ready");
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : "No se pudieron leer los datos");
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const importFiles = useCallback(async (files: FileList | null) => {
    if (!files?.length) return;
    setState("loading");
    try {
      const parsed = await Promise.all(
        [...files].map(async (file) => JSON.parse(await file.text()) as unknown),
      );
      const records = parsed.filter(isHealthExport) as HealthExport[];
      if (!records.length) throw new Error("Los archivos no contienen exportaciones compatibles.");
      const imported = buildHealthDashboard(records, {
        mode: "import",
        label: "Importado en este navegador",
      });
      setDashboard(imported);
      setSelectedDate(imported.days.at(-1)?.date ?? "");
      setState("ready");
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "No se pudieron importar los JSON");
      setState("error");
    }
  }, []);

  const day = useMemo(
    () => dashboard?.days.find((item) => item.date === selectedDate) ?? dashboard?.days.at(-1) ?? null,
    [dashboard, selectedDate],
  );

  if (state === "loading" && !dashboard) {
    return (
      <main className="loading-shell" aria-live="polite">
        <div className="loading-mark">A</div>
        <p>Leyendo tu historial local…</p>
      </main>
    );
  }

  if (state === "error" || !dashboard || !day) {
    return (
      <main className="error-shell">
        <a className="brand" href="#inicio"><span className="brand-mark">A</span><span>Atrio</span></a>
        <section>
          <p className="eyebrow">Fuente no disponible</p>
          <h1>No pudimos leer los datos locales.</h1>
          <p>{error || "La carpeta no contiene JSON compatibles."}</p>
          <div className="hero-actions">
            <button className="primary-action" type="button" onClick={() => void load()}>Reintentar ↗</button>
            <label className="secondary-action">Importar JSON<input type="file" accept=".json,application/json" multiple onChange={(event) => void importFiles(event.target.files)} /></label>
          </div>
        </section>
      </main>
    );
  }

  const coverage = day.availableSignals.length;
  const latest = dashboard.days.at(-1)?.date === day.date;

  return (
    <main>
      <nav className="topbar" aria-label="Navegación principal">
        <a className="brand" href="#inicio" aria-label="Atrio, inicio">
          <span className="brand-mark" aria-hidden="true">A</span><span>Atrio</span>
        </a>
        <div className="section-nav">
          <a href="#inicio">Hoy</a><a href="#tendencias">Tendencias</a><a href="#metodo">Método</a>
        </div>
        <div className="nav-tools">
          <span className="source-label"><i className="live-dot" /> {dashboard.source.label}</span>
          <label className="import-control" title="Los archivos se analizan en este navegador y no se suben">
            Importar <input type="file" accept=".json,application/json" multiple onChange={(event) => void importFiles(event.target.files)} />
          </label>
          <button className="refresh-control" type="button" onClick={() => void load()} aria-label="Volver a leer la fuente local">↻</button>
        </div>
      </nav>

      <section className="hero" id="inicio">
        <div className="hero-copy">
          <div className="hero-kicker-row">
            <p className="eyebrow">Lectura del {formatDate(day.date, true)} · {latest ? "último archivo" : "histórico"}</p>
            <select value={day.date} onChange={(event) => setSelectedDate(event.target.value)} aria-label="Seleccionar día">
              {dashboard.days.map((item) => <option key={item.date} value={item.date}>{formatDate(item.date)}</option>)}
            </select>
          </div>
          <h1>{day.recommendation.headline}</h1>
          <p className="hero-summary">{day.recommendation.body}</p>
          <div className="hero-actions">
            <button className="primary-action" type="button" onClick={() => document.querySelector("#calidad")?.scrollIntoView({ behavior: "smooth" })}>
              {day.recommendation.action} <span aria-hidden="true">↗</span>
            </button>
            <span className="confidence">Confianza del análisis: {day.recommendation.confidence}</span>
          </div>
        </div>

        <aside className="readiness" aria-label="Estado del análisis">
          <div className="readiness-number" style={{ "--coverage": `${(coverage / dashboard.totalSignals) * 360}deg` } as React.CSSProperties}>
            <span>{coverage}</span><small>/ {dashboard.totalSignals} señales</small>
          </div>
          <div>
            <p className="readiness-label">Cobertura del archivo</p>
            <p className="readiness-note">
              {day.sampleCount} muestras · última lectura {formatClock(day.latestTimestamp)}. Atrio no rellena huecos con datos inventados.
            </p>
          </div>
        </aside>
      </section>

      <section className="metric-grid" aria-label="Métricas principales">
        <SleepMetric day={day} />

        <article className="metric score-metric">
          <header><p>Recuperación</p><span className="metric-state">Experimental</span></header>
          <div className="metric-value">{metricValue(day.recovery.score, "/ 100")}</div>
          <p className="metric-caption">{day.recovery.label} · {day.recovery.reason}</p>
          <div className="model-rule"><span style={{ width: `${day.recovery.score ?? 0}%` }} /></div>
        </article>

        <article className="metric score-metric">
          <header><p>Estrés fisiológico</p><span className="metric-state">No clínico</span></header>
          <div className="metric-value">{metricValue(day.stress.score, "/ 100")}</div>
          <p className="metric-caption">{day.stress.label} · {day.stress.reason}</p>
          <div className="model-rule orange"><span style={{ width: `${day.stress.score ?? 0}%` }} /></div>
        </article>

        <article className="metric">
          <header><p>Pulso</p><span className="metric-state">{day.heartRate.samples.length} muestras</span></header>
          <div className="metric-value">{metricValue(day.heartRate.average, "lpm")}</div>
          <p className="metric-caption">
            {day.heartRate.minimum === null ? "Sin lectura" : `Rango ${day.heartRate.minimum}–${day.heartRate.maximum} · reposo ${day.restingHeartRate ?? "—"} lpm`}
          </p>
          <div className="micro-chart" aria-hidden="true">
            {day.heartRate.samples.slice(-12).map((value, index) => {
              const min = day.heartRate.minimum ?? value;
              const max = day.heartRate.maximum ?? value + 1;
              return <span key={`${value}-${index}`} style={{ height: `${25 + ((value - min) / Math.max(max - min, 1)) * 65}%` }} />;
            })}
          </div>
        </article>

        <article className="metric">
          <header><p>Movimiento</p><span className="metric-state">Día en curso</span></header>
          <div className="metric-value">{metricValue(day.steps, "pasos")}</div>
          <p className="metric-caption">{day.exerciseMinutes === null ? "Ejercicio aún sin registrar" : `${day.exerciseMinutes} min de ejercicio`}</p>
          <div className="progress-track" aria-hidden="true"><span style={{ width: `${Math.min(((day.steps ?? 0) / 10_000) * 100, 100)}%` }} /></div>
          <p className="progress-note">Referencia visual 10.000 · no es un objetivo médico</p>
        </article>
      </section>

      <section className="decision-strip" aria-label="Próxima decisión sugerida">
        <p className="eyebrow">Por qué esta recomendación</p>
        <div>
          <h2>{coverage < 5 ? "La incertidumbre también es una señal." : "La decisión se compara con tu propia línea base."}</h2>
          <p>
            {coverage < 5
              ? "Sin HRV, pulso en reposo y temperatura, una puntuación cerrada parecería precisa pero sería engañosa. Atrio espera datos suficientes."
              : "Las variaciones personales importan más que una tabla poblacional. Atrio pondera sueño, HRV y pulso en reposo."}
          </p>
        </div>
        <span className="decision-time">Actualizado · {formatClock(day.latestTimestamp)}</span>
      </section>

      <section className="quality-section" id="calidad">
        <header className="section-heading">
          <div><p className="eyebrow">Calidad de entrada</p><h2>Qué sabe Atrio. Y qué no.</h2></div>
          <p>Las métricas vacías permanecen visibles para que puedas corregir el Atajo o la futura API, no para castigarte con un score incompleto.</p>
        </header>
        <div className="signal-table">
          {SIGNALS.map((signal) => {
            const ready = day.availableSignals.includes(signal);
            const critical = ["sleep", "hrv", "resting_heart_rate"].includes(signal);
            return (
              <div className="signal-row" key={signal}>
                <span className={`signal-indicator ${ready ? "ready" : ""}`} aria-hidden="true" />
                <strong>{SIGNAL_LABELS[signal]}</strong>
                <span>{critical ? "Clave para recuperación" : "Contexto complementario"}</span>
                <b>{ready ? "Disponible" : "Sin datos"}</b>
              </div>
            );
          })}
        </div>
      </section>

      <section className="trends-section" id="tendencias">
        <header className="section-heading">
          <div><p className="eyebrow">Cambio, no ruido</p><h2>Tendencias con memoria.</h2></div>
          <p>La línea diaria muestra lo observado. La media móvil solo se activa al reunir siete días reales.</p>
        </header>
        <div className="trend-layout">
          <article className="trend-panel">
            <header><div><p>Sueño</p><strong>Media móvil · 7 días</strong></div><span>{dashboard.trends.sleep.filter((point) => point.value !== null).length} días</span></header>
            <TrendChart points={dashboard.trends.sleep} label="sueño" unit="min" />
          </article>
          <aside className="model-stack">
            <article>
              <p className="eyebrow">Recuperación</p>
              <strong>{dashboard.days.filter((item) => item.hrv !== null && item.restingHeartRate !== null && item.sleep.minutes !== null).length} / {dashboard.modelRequirements.recovery} días</strong>
              <p>Se activa tras una semana de calibración más el día actual.</p>
            </article>
            <article>
              <p className="eyebrow">Estrés</p>
              <strong>{dashboard.days.filter((item) => item.hrv !== null && item.restingHeartRate !== null).length} / {dashboard.modelRequirements.stress} días</strong>
              <p>Necesita dos semanas de línea base fisiológica.</p>
            </article>
          </aside>
        </div>

        <div className="forecast-grid">
          {dashboard.forecasts.map((forecast) => (
            <article className="forecast-card" key={forecast.key}>
              <header><p>{forecast.label}</p><span>{forecast.confidence}</span></header>
              {forecast.next7Days ? (
                <><strong>{forecast.direction}</strong><p>Próxima semana: {forecast.next7Days[0]}–{forecast.next7Days.at(-1)} {forecast.unit}</p></>
              ) : (
                <><strong>{forecast.observedDays} / {forecast.requiredDays}</strong><p>La previsión se desbloquea con {forecast.requiredDays} días observados.</p></>
              )}
              <div className="forecast-progress"><span style={{ width: `${Math.min((forecast.observedDays / forecast.requiredDays) * 100, 100)}%` }} /></div>
            </article>
          ))}
        </div>
      </section>

      <section className="method-section" id="metodo">
        <header className="section-heading inverse">
          <div><p className="eyebrow">Método abierto</p><h2>Útil, explicable y tuyo.</h2></div>
          <p>Atrio es una herramienta de orientación personal, no un dispositivo médico. Cada score declara sus datos mínimos y su confianza.</p>
        </header>
        <div className="method-grid">
          <article><span>01</span><h3>Datos locales primero</h3><p>La carpeta se lee desde localhost. La importación manual se procesa en el navegador y no sale del dispositivo.</p></article>
          <article><span>02</span><h3>Tu línea base</h3><p>Recuperación y estrés se comparan con tu historial, no con una persona promedio ficticia.</p></article>
          <article><span>03</span><h3>Predicción honesta</h3><p>Las tendencias se bloquean cuando no hay historia suficiente. “No sé” es mejor que una cifra decorativa.</p></article>
        </div>
        <footer>
          <span>Atrio · local-first health intelligence</span>
          <span>{dashboard.source.files} archivo{dashboard.source.files === 1 ? "" : "s"} procesado{dashboard.source.files === 1 ? "" : "s"} · schema {day.schemaVersion}</span>
        </footer>
      </section>
    </main>
  );
}
