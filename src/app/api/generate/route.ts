import { NextRequest, NextResponse } from "next/server";
import { generateIdeas, streamGenerateIdeas } from "@/lib/generate";
import { validateAnswers } from "@/lib/quiz";
import {
  bumpMemoryTotal,
  checkAndConsumeQuota,
  getMemoryTotal,
  getRedis,
  getTotalGenerations,
} from "@/lib/redis";
import type { GenerateRequest, GenerateStreamEvent } from "@/lib/types";

export const runtime = "nodejs";
/** 两段生成仍可能超过默认 10s */
export const maxDuration = 60;
/** 靠近 DeepSeek：美东默认区延迟高，容易超时后整批掉进模板 */
export const preferredRegion = ["hkg1", "sin1"];

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") || "unknown";
}

function regionInfo() {
  return process.env.VERCEL_REGION ?? null;
}

async function bumpTotal(): Promise<number> {
  if (getRedis()) {
    return getTotalGenerations();
  }
  return bumpMemoryTotal();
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

    const region = regionInfo();
    // 只有显式 stream:true 才走 NDJSON；旧缓存前端用 res.json()，默认必须回普通 JSON
    const useStream = body.stream === true;

    if (!useStream) {
      const ideas = await generateIdeas({
        answers: body.answers,
        feedback: body.feedback,
        round: body.round,
      });
      const totalGenerations = await bumpTotal();
      return NextResponse.json({ ideas, totalGenerations, region });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: GenerateStreamEvent) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        };

        try {
          let totalGenerations = 0;
          let bumped = false;

          for await (const chunk of streamGenerateIdeas({
            answers: body.answers,
            feedback: body.feedback,
            round: body.round,
          })) {
            if (!bumped) {
              totalGenerations = await bumpTotal();
              bumped = true;
            }
            send({
              type: chunk.phase,
              ideas: chunk.ideas,
              totalGenerations,
              region,
            });
          }

          if (!bumped) {
            totalGenerations = await bumpTotal();
            send({
              type: "final",
              ideas: [],
              totalGenerations,
              region,
            });
          }
        } catch (error) {
          console.error(error);
          const message =
            error instanceof Error ? error.message : "生成失败，请稍后再试";
          send({ type: "error", error: message });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(error);
    const message =
      error instanceof Error ? error.message : "生成失败，请稍后再试";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  const total = getRedis() ? await getTotalGenerations() : getMemoryTotal();
  return NextResponse.json({
    totalGenerations: total,
    region: regionInfo(),
    preferredRegion: ["hkg1", "sin1"],
  });
}
