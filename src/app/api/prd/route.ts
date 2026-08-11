import { NextRequest, NextResponse } from "next/server";
import { generateMiniPrd } from "@/lib/generate";
import { inferAnswersFromPolish } from "@/lib/polish";
import { validateAnswers } from "@/lib/quiz";
import { checkAndConsumePrdQuota } from "@/lib/redis";
import type { PrdRequest } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;
export const preferredRegion = ["hkg1", "sin1"];

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as PrdRequest;
    const title = body?.idea?.title?.trim();
    const summary = body?.idea?.summary?.trim() || title;

    if (!title) {
      return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
    }

    const hasPolish = Boolean(body.polish);
    let answers = body.answers;

    if (hasPolish && body.polish) {
      answers = inferAnswersFromPolish(
        body.polish.coverage,
        body.polish.history,
        body.answers,
      );
    } else if (!answers) {
      return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
    } else {
      const invalid = validateAnswers(answers);
      if (invalid) {
        return NextResponse.json({ error: invalid }, { status: 400 });
      }
    }

    const quota = await checkAndConsumePrdQuota(clientIp(req));
    if (!quota.ok) {
      return NextResponse.json({ error: quota.message }, { status: 429 });
    }

    const prd = await generateMiniPrd({
      idea: { title, summary },
      answers,
      polish: body.polish,
    });

    return NextResponse.json({ prd });
  } catch (error) {
    console.error(error);
    const message =
      error instanceof Error ? error.message : "Brief 生成失败，请稍后再试";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
