import { buildHealthDashboard, isHealthExport, type HealthExport } from "../../lib/health";

export const dynamic = "force-dynamic";

async function readApiSource(url: string): Promise<HealthExport[]> {
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Health API responded with ${response.status}`);
  const payload: unknown = await response.json();
  const candidates = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object" && "items" in payload
      ? (payload as { items?: unknown }).items
      : [payload];
  return Array.isArray(candidates) ? candidates.filter(isHealthExport) : [];
}

async function readLocalSource(directory: string): Promise<HealthExport[]> {
  const [{ readdir, readFile }, path] = await Promise.all([
    import("node:fs/promises"),
    import("node:path"),
  ]);
  const files = (await readdir(directory))
    .filter((file) => file.toLowerCase().endsWith(".json"))
    .sort()
    .slice(-400);
  const records: HealthExport[] = [];
  for (const file of files) {
    try {
      const payload: unknown = JSON.parse(await readFile(path.join(directory, file), "utf8"));
      if (isHealthExport(payload)) records.push(payload);
    } catch {
      // A malformed export is skipped so one bad day cannot block the dashboard.
    }
  }
  return records;
}

async function readLocalConfigDirectory(): Promise<string | undefined> {
  try {
    const [{ readFile }, path] = await Promise.all([
      import("node:fs/promises"),
      import("node:path"),
    ]);
    const config = JSON.parse(
      await readFile(path.join(process.cwd(), ".health-source.json"), "utf8"),
    ) as { directory?: unknown };
    return typeof config.directory === "string" ? config.directory : undefined;
  } catch {
    return undefined;
  }
}

export async function GET() {
  try {
    const apiUrl = process.env.HEALTH_API_URL?.trim();
    const localDirectoryValue = process.env.HEALTH_DATA_DIR?.trim();
    // Wrangler URL-encodes spaces in local secret values, sometimes more than once.
    const environmentDirectory = localDirectoryValue
      ? localDirectoryValue.replace(/%(?:25)*20/gi, " ")
      : undefined;
    const localDirectory = (await readLocalConfigDirectory()) ?? environmentDirectory;
    let records: HealthExport[];
    let mode: "api" | "local" | "demo";
    let label: string;

    if (apiUrl) {
      records = await readApiSource(apiUrl);
      mode = "api";
      label = "API privada";
    } else {
      const directory = localDirectory || `${process.cwd()}/examples/health-data`;
      records = await readLocalSource(directory);
      mode = localDirectory ? "local" : "demo";
      label = localDirectory ? "Carpeta local" : "Datos de ejemplo";
    }

    return Response.json(buildHealthDashboard(records, { mode, label }), {
      headers: { "cache-control": "no-store, max-age=0" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo leer la fuente de datos";
    return Response.json(
      {
        error: "DATA_SOURCE_UNAVAILABLE",
        message,
        hint: "Comprueba HEALTH_DATA_DIR o HEALTH_API_URL y vuelve a intentarlo.",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
