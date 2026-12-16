/**
 * Window-side diagnostic logging: forwards uncaught errors and console warnings to the desktop
 * main process's log file. The browser viewer has no log file, so these calls are no-ops there.
 */
import { desktop, type DiagnosticLogLevel } from './desktop/api';

const MAX_MESSAGE_CHARS = 4_000;
const MAX_STACK_CHARS = 12_000;

export function logDiagnostic(
  level: DiagnosticLogLevel,
  scope: string,
  message: string,
  stack?: string,
): void {
  try {
    desktop().logEvent({
      level,
      scope,
      message: message.slice(0, MAX_MESSAGE_CHARS),
      ...(stack ? { stack: stack.slice(0, MAX_STACK_CHARS) } : {}),
    });
  } catch {
    // The window can be closing; logging must not cause another error.
  }
}

export function logDiagnosticError(scope: string, error: unknown, context?: string): void {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  logDiagnostic('error', scope, context ? `${context}: ${message}` : message, stack);
}

function describe(arg: unknown): string {
  if (arg instanceof Error) return arg.stack ?? arg.message;
  if (typeof arg === 'string') return arg;
  try {
    return JSON.stringify(arg) ?? String(arg);
  } catch {
    return String(arg);
  }
}

let isInstalled = false;

/** Log uncaught errors, unhandled rejections and console warnings to the desktop log file. */
export function installRendererLogging(): void {
  if (isInstalled) return;
  isInstalled = true;
  window.addEventListener('error', (event) => {
    const error = event.error;
    const message = error instanceof Error ? error.message : event.message || 'Script error';
    const details =
      error instanceof Error
        ? error.stack
        : `${event.filename || 'script'}:${event.lineno || 0}:${event.colno || 0}`;
    logDiagnostic('error', 'renderer', `Uncaught error: ${message}`, details);
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    if (reason instanceof Error) {
      logDiagnostic('error', 'renderer', `Unhandled rejection: ${reason.message}`, reason.stack);
    } else {
      logDiagnostic('error', 'renderer', `Unhandled rejection: ${describe(reason)}`);
    }
  });
  for (const level of ['warn', 'error'] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      logDiagnostic(level, 'renderer', args.map(describe).join(' '));
    };
  }
  logDiagnostic('info', 'renderer', 'Window started');
}
