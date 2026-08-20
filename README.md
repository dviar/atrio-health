# Atrio

Atrio convierte exportaciones diarias de Apple Health y Apple Watch en decisiones explicables. Es local-first, privado y open source: enseña lo que sabe, bloquea los scores sin datos suficientes y evita presentar ruido como una recomendación.

> Atrio no es un dispositivo médico ni ofrece diagnóstico. Sus modelos de recuperación, estrés y previsión son experimentales.

## Qué incluye el MVP

- lectura automática de una carpeta local con uno o varios JSON;
- importación manual de JSON dentro del navegador, sin subirlos;
- sueño total, eficiencia y distribución por fases;
- pulso, pulso en reposo, HRV, pasos, ejercicio y el resto de señales disponibles;
- control de cobertura para las 11 familias de métricas del esquema actual;
- media móvil de 7 días;
- recuperación experimental tras 7 días previos completos;
- estrés fisiológico experimental tras 14 días previos completos;
- previsión lineal exploratoria de 7 días tras 14 observaciones;
- adaptador preparado para sustituir la carpeta por una API.

## Principio de producto

Cada superficie responde a una pregunta práctica:

| Superficie | Pregunta |
| --- | --- |
| Recomendación diaria | ¿Conviene apretar, mantener o recuperar? |
| Cobertura | ¿Puedo confiar en esa recomendación? |
| Tendencia y media móvil | ¿Es un cambio sostenido o ruido de un día? |
| Estrés fisiológico | ¿Las señales corporales se alejan de mi línea base? |
| Previsión | ¿Hacia dónde apunta el patrón si continúa? |

## Inicio local

Requiere Node.js 22.13 o posterior.

```bash
npm install
cp .health-source.example.json .health-source.json
npm run dev
```

Edita `.health-source.json` y añade la ruta absoluta a la carpeta que contiene tus exportaciones. Este archivo está ignorado por Git.

```json
{
  "directory": "/ruta/absoluta/a/apple-health-json"
}
```

Abre [http://localhost:3000](http://localhost:3000). El servidor local vuelve a leer la carpeta cada vez que pulsas recargar.

Como alternativa, copia `.env.example` a `.env.local` y configura `HEALTH_DATA_DIR`. La configuración `.health-source.json` tiene prioridad en desarrollo porque maneja de forma fiable rutas con espacios en macOS.

## Esquema de entrada

Cada archivo representa un día y debe incluir `date`. Las métricas son arrays de muestras `{ value, timestamp, source, unit }`; el sueño usa `{ start, end, source, stage }`.

```json
{
  "schema_version": "1",
  "date": "2026-01-01",
  "heart_rate": [
    { "value": 68, "timestamp": "1 ene 2026, 8:02", "unit": "bpm" }
  ],
  "sleep": [
    { "start": "31 dic 2025, 23:30", "end": "1 ene 2026, 7:30", "stage": "Core" }
  ]
}
```

El parser admite timestamps ISO y fechas en español como las que genera Atajos. Consulta `examples/health-data/` para ver un archivo sintético completo. No uses datos reales como fixture público.

## Conectar una API

Configura `HEALTH_API_URL` en `.env.local`. Tiene prioridad sobre `HEALTH_DATA_DIR` en el adaptador de producción.

La API puede devolver:

- una exportación diaria;
- un array de exportaciones;
- `{ "items": [...] }`.

El motor analítico vive en `app/lib/health.ts` y no depende de la fuente. Así la futura API puede sustituir al sistema de archivos sin reescribir la interfaz ni los modelos.

## Privacidad

- `.env.local` y `.health-source.json` nunca se versionan.
- La ruta absoluta no se devuelve al navegador.
- La importación manual se procesa en memoria en el navegador.
- Los JSON reales no forman parte del repositorio.
- No despliegues una carpeta local dentro de `public/`.

## Validación

```bash
npm run lint
npx tsc --noEmit
npm test
```

Los tests verifican el render inicial, las fechas españolas, el cálculo de sueño y que recuperación, estrés y previsiones permanezcan bloqueados hasta reunir historia suficiente.

## Roadmap

- API autenticada y almacenamiento cifrado;
- carga aguda/crónica y strain por zonas cardiacas;
- detección de cambios de régimen y anomalías personales;
- deuda de sueño y consistencia horaria;
- contexto de entrenamiento, enfermedad, alcohol y hábitos;
- validación contra resultados subjetivos y wearables de referencia;
- aplicación instalable y dominio propio.

## Licencia

MIT. Consulta [LICENSE](LICENSE).
