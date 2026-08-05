# vibe coding 灵感生成器

6 道问卷题，生成 5 个对齐你时间难度的 vibe coding 选题（标题 + 描述）。单页 Web，免登录，中文优先。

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
- 风控：`RATE_LIMIT_PER_HOUR` / `RATE_LIMIT_PER_DAY` / `GLOBAL_DAILY_CAP`

## 部署

推到 Vercel，配置同上环境变量即可。
