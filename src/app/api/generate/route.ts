import { NextRequest, NextResponse } from "next/server";
import { generateIdeas } from "@/lib/generate";
import { validateAnswers } from "@/lib/quiz";
import {
  bumpMemoryTotal,
  checkAndConsumeQuota,
  getMemoryTotal,
  getRedis,
  getTotalGenerations,
} from "@/lib/redis";
import type { GenerateRequest } from "@/lib/types";

export const runtime = "nodejs";
/** 两轮 LLM（选题 + 评审）需要更长时间；默认 10s 会被网关掐掉 → 前端 Failed to fetch */
export const maxDuration = 60;
/** 靠近 DeepSeek：美东默认区延迟高，容易超时后整批掉进模板 */
export const preferredRegion = ["hkg1", "sin1"];

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as GenerateRequest;
    if (!body?.answers || typeof body.round !== "number") {
      return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
    }

    const invalid = validateAnswers(body.answers);
    if (invalid) {
      return NextResponse.json({ error: invalid }, { status: 400 });
    }

    const quota = await checkAndConsumeQuota(clientIp(req));
    if (!quota.ok) {
      return NextResponse.json({ error: quota.message }, { status: 429 });
    }

    const ideas = await generateIdeas({
      answers: body.answers,
      feedback: body.feedback,
      round: body.round,
    });

    let totalGenerations = 0;
    if (getRedis()) {
      totalGenerations = await getTotalGenerations();
    } else {
      totalGenerations = bumpMemoryTotal();
    }

    return NextResponse.json({ ideas, totalGenerations });
  } catch (error) {
    console.error(error);
    const message =
      error instanceof Error ? error.message : "生成失败，请稍后再试";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  const total = getRedis() ? await getTotalGenerations() : getMemoryTotal();
  return NextResponse.json({ totalGenerations: total });
}
