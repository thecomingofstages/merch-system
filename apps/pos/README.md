# apps/pos

The on-site sales app (tablet, landscape). Its own Next.js server adds `ADMIN_ACCESS_TOKEN` to the calls it forwards to `apps/server` (`src/app/api/[...path]/route.ts`, F7), and passes only the calls the POS makes.

| What | How |
| --- | --- |
| Run | `npm run dev -w apps/pos` (port 3002); copy `.env.example` to `.env.local` |
| Check | `npm run lint -w apps/pos`, `npm run typecheck -w apps/pos`, `npm run test -w apps/pos` |
| Build | `npm run build -w apps/pos` |

## On the VM (I5)

`npm ci && npm run build -w apps/pos`, with `NEXT_PUBLIC_API_URL` and `ADMIN_ACCESS_TOKEN` in `apps/pos/.env.production.local`. Then run it under `pm2` (`ecosystem.config.cjs` at the repo root) and put HTTPS in front (the camera needs it), for example `tailscale serve --bg --https=8443 http://127.0.0.1:3002`. Rebuild after changing `NEXT_PUBLIC_API_URL`.
