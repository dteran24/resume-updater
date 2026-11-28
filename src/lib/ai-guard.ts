import crypto from "crypto";
import {
  getGlobalDailySpendUsd,
  getGlobalMonthlySpendUsd,
  getIpDailyActionCount,
  getSetting,
  getUserDailyActionCount,
  recordAiUsage,
  setSetting,
} from "@/lib/db";
import type { QuotaSummary } from "@/types/resume";

// Official gemini-4-neon standard pricing (USD per 1M tokens)
export const NEON_INPUT_USD_PER_M = 3.0;
export const NEON_OUTPUT_USD_PER_M = 15.0; // Output + thinking tokens

export type AiAction =
  | "import"
  | "pool-tag"
  | "bullet-improve"
  | "generate"
  | "tailor"
  | "job-fetch";

// Default budgets ($6.75/month, $0.75/day)
export function getMonthlyGlobalBudgetUsd(): number {
  const raw = Number(process.env.MONTHLY_GLOBAL_BUDGET_USD);
  return Number.isFinite(raw) && raw > 0 ? raw : 6.75;
}

export function getDailyGlobalBudgetUsd(): number {
  const raw = Number(process.env.DAILY_GLOBAL_BUDGET_USD);
  return Number.isFinite(raw) && raw > 0 ? raw : 0.75;
}

// Conservative pre-flight cost reservation (USD) to avoid overshooting caps
const PREFLIGHT_RESERVATION_USD: Record<AiAction, number> = {
  import: 0.05,
  "pool-tag": 0.02,
  "bullet-improve": 0.015,
  generate: 0.12,
  tailor: 0.12,
  "job-fetch": 0,
};

export const DAILY_USER_LIMITS: Record<AiAction, number> = {
  import: 3,
  "pool-tag": 12,
  "bullet-improve": 23,
  generate: 3,
  tailor: 5,
  "job-fetch": 23,
};

// Slightly higher IP cap so shared office/home Wi-Fi doesn't block a couple of real users
const DAILY_IP_LIMITS: Record<AiAction, number> = {
  import: 9,
  "pool-tag": 36,
  "bullet-improve": 60,
  generate: 9,
  tailor: 14,
  "job-fetch": 45,
};

export interface TokenUsage {
  promptTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalTokens: number;
}

export function estimateNeonCostUsd(usage: {
  promptTokens: number;
  outputTokens: number;
  thoughtTokens: number;
}): number {
  const inputCost = (Math.max(0, usage.promptTokens) / 1_000_000) * NEON_INPUT_USD_PER_M;
  const outputCost =
    ((Math.max(0, usage.outputTokens) + Math.max(0, usage.thoughtTokens)) / 1_000_000) *
    NEON_OUTPUT_USD_PER_M;
  return Number((inputCost + outputCost).toFixed(6));
}

export function hashClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const rawIp = (forwarded?.split(",")[0] || realIp || "local").trim();
  const salt = process.env.AUTH_SECRET || "readycv-ip-salt";
  return crypto.createHash("sha256").update(`${salt}:${rawIp}`).digest("hex").slice(0, 24);
}

export class GuardError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GuardError";
    this.status = status;
  }
}

export function isUnlimitedUser(userEmail?: string | null): boolean {
  const email = userEmail?.trim().toLowerCase();
  if (!email) return false;
  const raw = process.env.UNLIMITED_AI_EMAILS || "";
  if (!raw.trim()) return false;
  const allowed = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email);
}

export function isAiCreditsExhausted(): boolean {
  if (process.env.AI_DISABLED === "true") return true;
  return getSetting("ai_credits_exhausted") === "true";
}

export function markAiCreditsExhausted(reason?: string): void {
  setSetting("ai_credits_exhausted", "true");
  if (reason) {
    setSetting("ai_credits_exhausted_reason", reason.slice(0, 300));
  }
}

export function clearAiCreditsExhausted(): void {
  setSetting("ai_credits_exhausted", null);
  setSetting("ai_credits_exhausted_reason", null);
}

// Per-user in-flight concurrency lock (prevents parallel burst attacks)
const activeUserRequests = new Set<string>();

export function acquireAiGuard(
  userId: string,
  ipHash: string,
  action: AiAction,
  userEmail?: string | null
): () => void {
  if (action !== "job-fetch") {
    if (isAiCreditsExhausted()) {
      throw new GuardError(
        "All AI features are currently disabled because AI credits are exhausted. Manual editing and PDF/Markdown export still work.",
        503
      );
    }

    const monthlyBudget = getMonthlyGlobalBudgetUsd();
    const dailyBudget = getDailyGlobalBudgetUsd();
    const reservation = PREFLIGHT_RESERVATION_USD[action];

    const monthlySpend = getGlobalMonthlySpendUsd();
    if (monthlySpend + reservation > monthlyBudget) {
      throw new GuardError(
        "Monthly AI budget has been reached for this app. All AI usage is paused — manual editing and PDF/Markdown export still work.",
        503
      );
    }

    const dailySpend = getGlobalDailySpendUsd();
    if (dailySpend + reservation > dailyBudget) {
      throw new GuardError(
        "Daily AI budget has been reached. All AI usage is paused until tomorrow — manual editing and PDF/Markdown export still work.",
        503
      );
    }
  }

  const unlimited = isUnlimitedUser(userEmail);
  if (!unlimited) {
    const userLimit = DAILY_USER_LIMITS[action];
    const userCount = getUserDailyActionCount(userId, action);
    if (userCount >= userLimit) {
      throw new GuardError(
        `You've reached your daily limit (${userLimit}/day) for this action. Limit resets at midnight UTC.`,
        429
      );
    }

    const ipLimit = DAILY_IP_LIMITS[action];
    const ipCount = getIpDailyActionCount(ipHash, action);
    if (ipCount >= ipLimit) {
      throw new GuardError(
        "Too many requests from this network today. Please try again tomorrow.",
        429
      );
    }
  }

  if (action !== "job-fetch") {
    if (activeUserRequests.has(userId)) {
      throw new GuardError(
        "Another AI request is already running for your account. Please wait for it to finish.",
        429
      );
    }
    activeUserRequests.add(userId);
  }

  let released = false;
  return () => {
    if (!released && action !== "job-fetch") {
      released = true;
      activeUserRequests.delete(userId);
    }
  };
}

export function logCompletedAiAction(
  userId: string,
  ipHash: string,
  action: AiAction,
  usage?: TokenUsage
): void {
  const promptTokens = usage?.promptTokens ?? 0;
  const outputTokens = usage?.outputTokens ?? 0;
  const thoughtTokens = usage?.thoughtTokens ?? 0;
  const totalTokens =
    usage?.totalTokens ?? promptTokens + outputTokens + thoughtTokens;
  const estimatedCostUsd =
    action === "job-fetch"
      ? 0
      : estimateNeonCostUsd({ promptTokens, outputTokens, thoughtTokens });

  recordAiUsage({
    userId,
    ipHash,
    action,
    promptTokens,
    outputTokens,
    thoughtTokens,
    totalTokens,
    estimatedCostUsd,
  });
}

export function isGlobalBudgetPaused(): boolean {
  if (isAiCreditsExhausted()) return true;
  const monthlySpend = getGlobalMonthlySpendUsd();
  const dailySpend = getGlobalDailySpendUsd();
  return (
    monthlySpend + 0.02 > getMonthlyGlobalBudgetUsd() ||
    dailySpend + 0.02 > getDailyGlobalBudgetUsd()
  );
}

export function getUserQuotaSummary(
  userId: string,
  userEmail?: string | null
): QuotaSummary {
  return {
    dailyLimits: {
      import: {
        used: getUserDailyActionCount(userId, "import"),
        limit: DAILY_USER_LIMITS.import,
      },
      poolTag: {
        used: getUserDailyActionCount(userId, "pool-tag"),
        limit: DAILY_USER_LIMITS["pool-tag"],
      },
      generate: {
        used: getUserDailyActionCount(userId, "generate"),
        limit: DAILY_USER_LIMITS.generate,
      },
      tailor: {
        used: getUserDailyActionCount(userId, "tailor"),
        limit: DAILY_USER_LIMITS.tailor,
      },
    },
    globalBudgetPaused: isGlobalBudgetPaused(),
    creditsExhausted: isAiCreditsExhausted(),
    unlimited: isUnlimitedUser(userEmail),
  };
}
