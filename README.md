# Muse Lab · vibe coding 灵感生成器

两阶段入口：「帮我找方向」或「我有想法，帮我打磨」。

- **找方向**：6 道问卷 → 候选选题评审后最多呈现 5 个 → 可一键 Brief，或先打磨再出 Brief  
- **打磨**：固定 6 维、动态追问（直达最多 8 题 / 找方向后再进最多 5 题）→ 复用 MiniPrd Brief  

单页 Web，免登录，中文优先。

## 本地运行

```bash
npm install
cp .env.example .env.local
# 填入 OPENAI_API_KEY；可选填 Upstash Redis
npm run dev
```

未配置 `OPENAI_API_KEY` 时，会用本地模板 mock 结果，方便先看 UI。  
未配置 Redis 时，计数存在进程内存，刷新服务后归零。

## 环境变量

见 `.env.example`：

- `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL`
- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`
- 风控：`RATE_LIMIT_PER_HOUR` / `RATE_LIMIT_PER_DAY` / `GLOBAL_DAILY_CAP` / `POLISH_RATE_LIMIT_PER_HOUR`

## 部署

推到 Vercel，配置同上环境变量即可。
