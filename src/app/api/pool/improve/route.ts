import { NextResponse } from "next/server";
import { z } from "zod";
import {
  acquireAiGuard,
  GuardError,
  hashClientIp,
  logCompletedAiAction,
} from "@/lib/ai-guard";
import { handleApiError } from "@/lib/api-error";
import { requireUser } from "@/auth";
import { getSettingsStatus } from "@/lib/db";
import { improveBulletWithAI } from "@/lib/gemini";

const ImproveBulletSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Enter some text to improve.")
    .max(2500, "Text must be 2,500 characters or fewer."),
  roleLabel: z.string().trim().max(160).optional().default(""),
  multiLine: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  let release: (() => void) | null = null;
  try {
    const user = await requireUser();
    const ipHash = hashClientIp(request);
    const body = ImproveBulletSchema.parse(await request.json());

    const settings = getSettingsStatus();
    if (!settings.hasApiKey) {
      throw new GuardError(
        "Gemini API key is not configured. Add it in Settings to use AI bullet improvement.",
        400
      );
    }

    release = acquireAiGuard(user.id, ipHash, "bullet-improve", user.email);
    const { result, usage } = await improveBulletWithAI(body.text, {
      roleLabel: body.roleLabel,
      multiLine: body.multiLine,
    });
    logCompletedAiAction(user.id, ipHash, "bullet-improve", usage);

    return NextResponse.json({
      improvedText: result.improvedText || body.text,
      coachingTip: result.coachingTip,
    });
  } catch (error) {
    return handleApiError(error, "Failed to improve bullet point with AI.");
  } finally {
    release?.();
  }
}
