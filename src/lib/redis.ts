import { Redis } from "@upstash/redis";

let redis: Redis | null | undefined;

export function getRedis(): Redis | null {
  if (redis !== undefined) return redis;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    redis = null;
    return redis;
  }

  redis = new Redis({ url, token });
  return redis;
}

const TOTAL_KEY = "vibe:total_generations";
const DAY_KEY_PREFIX = "vibe:day:";
const IP_HOUR_PREFIX = "vibe:ip:hour:";
const IP_DAY_PREFIX = "vibe:ip:day:";
const PRD_IP_HOUR_PREFIX = "vibe:prd:ip:hour:";
const POLISH_IP_HOUR_PREFIX = "vibe:polish:ip:hour:";

function dayKey(d = new Date()): string {
  return `${DAY_KEY_PREFIX}${d.toISOString().slice(0, 10)}`;
}

function hourKey(ip: string, d = new Date()): string {
  const hour = d.toISOString().slice(0, 13);
  return `${IP_HOUR_PREFIX}${ip}:${hour}`;
}

function ipDayKey(ip: string, d = new Date()): string {
  return `${IP_DAY_PREFIX}${ip}:${d.toISOString().slice(0, 10)}`;
}

function prdHourKey(ip: string, d = new Date()): string {
  const hour = d.toISOString().slice(0, 13);
  return `${PRD_IP_HOUR_PREFIX}${ip}:${hour}`;
}

function polishHourKey(ip: string, d = new Date()): string {
  const hour = d.toISOString().slice(0, 13);
  return `${POLISH_IP_HOUR_PREFIX}${ip}:${hour}`;
}

export type RateLimitResult =
  | { ok: true }
  | { ok: false; reason: "ip" | "global"; message: string };

export async function checkAndConsumeQuota(ip: string): Promise<RateLimitResult> {
  const client = getRedis();
  const perHour = Number(process.env.RATE_LIMIT_PER_HOUR ?? 5);
  const perDay = Number(process.env.RATE_LIMIT_PER_DAY ?? 20);
  const globalCap = Number(process.env.GLOBAL_DAILY_CAP ?? 300);

  if (!client) {
    // 本地无 Redis：放行，但不持久计数
    return { ok: true };
  }

  const globalCount = Number((await client.get(dayKey())) ?? 0);
  if (globalCount >= globalCap) {
    return {
      ok: false,
      reason: "global",
      message: "今日灵感名额用完了，明天再来吧",
    };
  }

  const ipHour = Number((await client.get(hourKey(ip))) ?? 0);
  const ipDay = Number((await client.get(ipDayKey(ip))) ?? 0);
  if (ipHour >= perHour || ipDay >= perDay) {
    return {
      ok: false,
      reason: "ip",
      message: "你今天生成得有点猛，稍后再试或明天继续",
    };
  }

  const pipe = client.pipeline();
  pipe.incr(TOTAL_KEY);
  pipe.incr(dayKey());
  pipe.expire(dayKey(), 60 * 60 * 48);
  pipe.incr(hourKey(ip));
  pipe.expire(hourKey(ip), 60 * 60 * 2);
  pipe.incr(ipDayKey(ip));
  pipe.expire(ipDayKey(ip), 60 * 60 * 48);
  await pipe.exec();

  return { ok: true };
}

/** Brief 单独限流：不占用灵感总数，避免点选题就被计一次生成 */
export async function checkAndConsumePrdQuota(
  ip: string,
): Promise<RateLimitResult> {
  const client = getRedis();
  const perHour = Number(process.env.PRD_RATE_LIMIT_PER_HOUR ?? 30);

  if (!client) {
    return { ok: true };
  }

  const ipHour = Number((await client.get(prdHourKey(ip))) ?? 0);
  if (ipHour >= perHour) {
    return {
      ok: false,
      reason: "ip",
      message: "Brief 生成太频繁了，稍后再点",
    };
  }

  await client.incr(prdHourKey(ip));
  await client.expire(prdHourKey(ip), 60 * 60 * 2);
  return { ok: true };
}

/** Path 2 下一问限流：不占用灵感生成配额 */
export async function checkAndConsumePolishQuota(
  ip: string,
): Promise<RateLimitResult> {
  const client = getRedis();
  const perHour = Number(process.env.POLISH_RATE_LIMIT_PER_HOUR ?? 40);

  if (!client) {
    return { ok: true };
  }

  const ipHour = Number((await client.get(polishHourKey(ip))) ?? 0);
  if (ipHour >= perHour) {
    return {
      ok: false,
      reason: "ip",
      message: "打磨提问太频繁了，稍后再试",
    };
  }

  await client.incr(polishHourKey(ip));
  await client.expire(polishHourKey(ip), 60 * 60 * 2);
  return { ok: true };
}

export async function getTotalGenerations(): Promise<number> {
  const client = getRedis();
  if (!client) return 0;
  return Number((await client.get(TOTAL_KEY)) ?? 0);
}

/** 本地无 Redis 时的进程内计数（仅开发演示） */
let memoryTotal = 0;

export function bumpMemoryTotal(): number {
  memoryTotal += 1;
  return memoryTotal;
}

export function getMemoryTotal(): number {
  return memoryTotal;
}
