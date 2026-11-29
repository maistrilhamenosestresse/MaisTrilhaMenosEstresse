export type Verdict = "PASS" | "FAIL" | "BLOCKED";
export type SyntheticProfile = { id: string; jid: string; firstName: string; style: string; participants: number };
export type Interaction = {
  scenarioId: string; profileId: string; role: "client" | "admin"; feature: string; message: string; response: string;
  handler: string; tools: string[]; state: Record<string, unknown>; durationMs: number;
  expected: string; verdict: Verdict; reason: string; executionMode: "real_read_only" | "isolated_simulation" | "safety_block";
  quality?: { score: number; direct: boolean; concise: boolean; nonRepetitive: boolean; natural: boolean; issues: string[] };
};
export type RunnerReport = {
  generatedAt: string; safetyMode: "read_only_synthetic"; clients: number; interactions: number;
  totals: Record<Verdict, number>; coverage: Record<string, { pass: number; fail: number; blocked: number }>;
  executionModes: Record<Interaction["executionMode"], number>; averageQualityScore: number; automatedResponseScore: number;
  failures: Interaction[]; blocked: Interaction[]; durationMs: number;
};
