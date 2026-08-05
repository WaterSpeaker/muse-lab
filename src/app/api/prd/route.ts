import { NextRequest, NextResponse } from "next/server";
import { generateMiniPrd } from "@/lib/generate";
import { validateAnswers } from "@/lib/quiz";
import { checkAndConsumePrdQuota } from "@/lib/redis";
import type { PrdRequest } from "@/lib/types";

export const runtime = "nodejs";

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as PrdRequest;
    const title = body?.idea?.title?.trim();
    const summary = body?.idea?.summary?.trim();

    if (!body?.answers || !title || !summary) {
      return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
    }

    const invalid = validateAnswers(body.answers);
    if (invalid) {
      return NextResponse.json({ error: invalid }, { status: 400 });
    }

    const quota = await checkAndConsumePrdQuota(clientIp(req));
    if (!quota.ok) {
      return NextResponse.json({ error: quota.message }, { status: 429 });
    }

    const prd = await generateMiniPrd({
      idea: { title, summary },
      answers: body.answers,
    });

    return NextResponse.json({ prd });
  } catch (error) {
    console.error(error);
    const message =
      error instanceof Error ? error.message : "Brief 生成失败，请稍后再试";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
