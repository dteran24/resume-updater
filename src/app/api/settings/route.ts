import { NextResponse } from "next/server";
import { z } from "zod";
import { getOptionalUser, isAuthEnforced, isPublicMode, requireUser } from "@/auth";
import {
  clearAiCreditsExhausted,
  getUserQuotaSummary,
  isUnlimitedUser,
} from "@/lib/ai-guard";
import { handleApiError } from "@/lib/api-error";
import { getSettingsStatus, setSetting } from "@/lib/db";

export const runtime = "nodejs";

const UpdateSettingsSchema = z.object({
  apiKey: z.string().max(200).optional(),
  clearApiKey: z.boolean().optional(),
  resetAiCredits: z.boolean().optional(),
});

export async function GET() {
  const user = await getOptionalUser();
  const publicMode = isPublicMode();
  const authRequired = isAuthEnforced();
  const quotas = user ? getUserQuotaSummary(user.id, user.email) : null;

  return NextResponse.json(
    getSettingsStatus({
      publicMode,
      authRequired,
      user,
      quotas,
    })
  );
}

export async function PUT(request: Request) {
  try {
    const user = await requireUser();
    const body = UpdateSettingsSchema.parse(await request.json());
    const publicMode = isPublicMode();

    if (body.resetAiCredits) {
      if (publicMode && !isUnlimitedUser(user.email)) {
        return NextResponse.json(
          { error: "Only an admin/unlimited user can re-enable AI credits." },
          { status: 403 }
        );
      }
      clearAiCreditsExhausted();
    }

    if (body.clearApiKey || body.apiKey !== undefined) {
      if (publicMode) {
        return NextResponse.json(
          { error: "API key settings are managed by the server in public mode." },
          { status: 403 }
        );
      }
      if (body.clearApiKey) {
        setSetting("gemini_api_key", null);
      } else if (body.apiKey !== undefined && body.apiKey.trim() !== "") {
        setSetting("gemini_api_key", body.apiKey.trim());
        clearAiCreditsExhausted();
      }
    }

    return NextResponse.json(
      getSettingsStatus({
        publicMode,
        authRequired: isAuthEnforced(),
        user,
        quotas: getUserQuotaSummary(user.id, user.email),
      })
    );
  } catch (error) {
    return handleApiError(error, "Failed to update settings.");
  }
}
