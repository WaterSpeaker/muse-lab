import { NextResponse } from "next/server";
import { getMemoryTotal, getRedis, getTotalGenerations } from "@/lib/redis";

export const runtime = "nodejs";
export const preferredRegion = ["hkg1", "sin1"];

export async function GET() {
  const totalGenerations = getRedis()
    ? await getTotalGenerations()
    : getMemoryTotal();
  return NextResponse.json({
    totalGenerations,
    /** 本次函数实际落点，用于确认亚太区是否生效 */
    region: process.env.VERCEL_REGION ?? null,
    preferredRegion: ["hkg1", "sin1"],
  });
}
