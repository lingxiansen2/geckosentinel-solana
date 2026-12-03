import type { AgentRunTrace } from '../types';

const MAX_TRACES = 25;
const traces: AgentRunTrace[] = [];

export function recordAgentTrace(trace: AgentRunTrace): void {
  traces.unshift(trace);
  if (traces.length > MAX_TRACES) {
    traces.length = MAX_TRACES;
  }
}

export function getRecentAgentTraces(): AgentRunTrace[] {
  return [...traces];
}
