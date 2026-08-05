import { NextResponse } from "next/server";
import { getMemoryTotal, getRedis, getTotalGenerations } from "@/lib/redis";

export const runtime = "nodejs";

export async function GET() {
  const totalGenerations = getRedis()
    ? await getTotalGenerations()
    : getMemoryTotal();
  return NextResponse.json({ totalGenerations });
}
