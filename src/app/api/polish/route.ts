import { NextRequest, NextResponse } from "next/server";
import { generateNextPolishQuestion } from "@/lib/generate";
import { polishBudget } from "@/lib/polish";
import { checkAndConsumePolishQuota } from "@/lib/redis";
import type { PolishNextRequest, PolishSource } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;
export const preferredRegion = ["hkg1", "sin1"];

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

function isPolishSource(value: unknown): value is PolishSource {
  return value === "direct" || value === "from_path1";
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as PolishNextRequest;
    const title = body?.idea?.title?.trim();
    // 短想法种子可能只有 title；summary 缺省时用 title，避免误伤 400
    const summary = body?.idea?.summary?.trim() || title;

    if (!isPolishSource(body?.source) || !title) {
      return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
    }

    if (typeof body.askedCount !== "number" || body.askedCount < 0) {
      return NextResponse.json({ error: "askedCount 无效" }, { status: 400 });
    }

    if (body.askedCount > polishBudget(body.source)) {
      return NextResponse.json({ error: "已超过提问上限" }, { status: 400 });
    }

    const quota = await checkAndConsumePolishQuota(clientIp(req));
    if (!quota.ok) {
      return NextResponse.json({ error: quota.message }, { status: 429 });
    }

    const next = await generateNextPolishQuestion({
      source: body.source,
      idea: { title, summary },
      coverage: body.coverage ?? {},
      history: Array.isArray(body.history) ? body.history : [],
      askedCount: body.askedCount,
      answers: body.answers,
      continueGrill: Boolean(body.continueGrill),
    });

    return NextResponse.json(next);
  } catch (error) {
    console.error(error);
    const message =
      error instanceof Error ? error.message : "打磨提问失败，请稍后再试";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
