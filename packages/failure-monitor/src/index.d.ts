export interface Threshold { count: number; window: string }
export interface JiraOptions { projectKey: string; issueType?: string; labels?: string[]; priority?: string }
export interface Context { operation?: string; type?: string; executionId?: string }
export interface Owner { accountId: string }
export interface Lifecycle { fixedStatusIds?: string[]; onRecurrence?: 'create_issue' }
export interface Definition { code: string; threshold?: Threshold; jira?: Partial<JiraOptions>; owner?: Owner; lifecycle?: Lifecycle }
export interface Config { onReportingError?: (error: unknown) => void; service: string; environment: string; endpoint?: string; appName?: string; showLabels?: boolean; apiKey: string; defaults?: { threshold?: Threshold; jira?: Partial<JiraOptions>; owner?: Owner; lifecycle?: Lifecycle } }
export interface Monitor {
  init(config: Config): void;
  track(definition: Definition): { capture(error: unknown, context?: Context): Promise<void> };
  capture(code: string, error: unknown, context?: Context): Promise<void>;
  flush(): Promise<unknown>;
}
export const monitor: Monitor;
export function createMonitor(): Monitor;
export type FailureMonitor = Monitor;
export const failureMonitor: FailureMonitor;
export function createFailureMonitor(): FailureMonitor;
export function duration(value: string): number;
export function sanitize(value: unknown): string;
