type LogLevel = "info" | "warn" | "error" | "debug";

interface LogEntry {
  level: LogLevel;
  scope: string;
  message: string;
  data?: Record<string, unknown>;
  error?: unknown;
  timestamp: string;
}

function formatError(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    return {
      name: err.name,
      message: err.message,
      stack: err.stack,
    };
  }
  return { raw: String(err) };
}

function emit(entry: LogEntry) {
  const { level, scope, message, data, error, timestamp } = entry;
  const prefix = `[${timestamp}] [${level.toUpperCase()}] [${scope}]`;
  const payload: Record<string, unknown> = { ...data };
  if (error) {
    payload.error = formatError(error);
  }

  const line =
    Object.keys(payload).length > 0
      ? `${prefix} ${message} ${JSON.stringify(payload)}`
      : `${prefix} ${message}`;

  switch (level) {
    case "error":
      console.error(line);
      break;
    case "warn":
      console.warn(line);
      break;
    case "debug":
      if (process.env.NODE_ENV === "development") {
        console.debug(line);
      }
      break;
    default:
      console.log(line);
  }
}

export function createLogger(scope: string) {
  const ts = () => new Date().toISOString();

  return {
    info(message: string, data?: Record<string, unknown>) {
      emit({ level: "info", scope, message, data, timestamp: ts() });
    },
    warn(message: string, data?: Record<string, unknown>) {
      emit({ level: "warn", scope, message, data, timestamp: ts() });
    },
    error(message: string, error?: unknown, data?: Record<string, unknown>) {
      emit({ level: "error", scope, message, error, data, timestamp: ts() });
    },
    debug(message: string, data?: Record<string, unknown>) {
      emit({ level: "debug", scope, message, data, timestamp: ts() });
    },
  };
}
