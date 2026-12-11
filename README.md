# Ship It Shop — Vercel Agent Foundations Certification

A Next.js e-commerce app used as the hands-on project for the [Vercel Agent Foundations Certification](https://ship-sf-agent-foundations-docs.vercel.app/docs). The storefront brand is **Ship It Shop**; the backend it talks to is the Vercel Swag Store API.

The repo has two layers:

1. **A working storefront**: products, search, product pages, cart, promotions, and categories, backed by the live Vercel Swag Store API. There is no local product or cart database; reads happen in Server Components and mutations go through Server Actions, so the deployment-protection secret never reaches the client.
2. **Two AI agents**, built with the AI SDK, AI Elements, Vercel Workflows and Vercel Sandbox:
   - a **shopping agent** for customers, in the storefront chat (robot icon in the header);
   - a **store admin agent** for employees, at `/admin`.

## Tech stack

- **Next.js 16** (App Router) with **React 19**
- **TypeScript** (`strict`), `@/*` path alias → project root
- **Tailwind CSS v4** + **shadcn/ui** (new-york style); `lucide-react` icons
- **AI SDK 7** (`ai`, `@ai-sdk/react`, `@ai-sdk/workflow`), **Vercel Workflows** (`workflow`), and **Vercel Sandbox** (`@vercel/sandbox`) pre-installed for the workshop chapters
- **pnpm >= 11** (see `package.json` and `pnpm-lock.yaml`)

## Getting started

Prerequisites: Node.js 22+, [pnpm](https://pnpm.io) >= 11, and the [Vercel CLI](https://vercel.com/docs/cli).

1. Deploy the project to Vercel and clone your repository.
2. Link the folder to the Vercel project and pull its Development environment variables:

   ```bash
   vercel link
   vercel env pull .env.local
   ```

3. Install and run:

   ```bash
   pnpm install
   pnpm dev
   ```

Open [http://localhost:3000](http://localhost:3000). Products should load from the store API. The admin agent is at `/admin`; the demo password is defined in `lib/admin-auth.ts`.

The local `VERCEL_OIDC_TOKEN` expires after 12 hours. Run `vercel env pull .env.local` again when model or sandbox calls start failing with authentication errors.

## Environment variables

Names and purposes only. Values live in the Vercel project and in the gitignored `.env.local`; none are committed.

| Variable | Required | Purpose |
| --- | --- | --- |
| `BYPASS_SECRET` | Yes | Access secret for the Swag Store API. Sent by `lib/api.ts` on every store request. Server-only: never give it a `NEXT_PUBLIC_` prefix. |
| `API_BASE_URL` | No | Base URL of the store API. Defaults to `https://vercel-agentic-swag-store-api.vercel.app/api`. |
| `VERCEL_OIDC_TOKEN` | Local only | Written by `vercel env pull`. Authenticates Vercel AI Gateway and Vercel Sandbox calls during local development. On Vercel the platform provides it automatically. |
| `AI_GATEWAY_API_KEY` | Optional | Alternative to OIDC for AI Gateway only. Vercel Sandbox still needs the linked project. |
| `NEXT_PUBLIC_SITE_URL` | No | Public site URL used for metadata. Defaults to `http://localhost:3000`. |

`.env.example` is the template without values.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the dev server on http://localhost:3000 |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |

There is no test framework configured.

## Project structure

```
app/
  (store)/                     # storefront route group
  admin/                       # /admin dashboard + /admin/login (demo auth)
    api/chat/route.ts          # admin agent chat (under /admin so the login cookie and proxy.ts guard it)
    api/chat/[id]/stream/      # re-attach to an admin chat run
  api/
    chat/route.ts              # shopping agent chat: starts a durable workflow run and streams it
    chat/[id]/stream/          # re-attach to a shopping chat run after a refresh
lib/
  api.ts, types.ts, format.ts  # store API client, shared types, formatPrice() (prices are integer cents)
  agent.ts                     # model id, shopping instructions, shopping message types
  tools.ts                     # shopping tools: searchProducts, getAllCategories, getProductDetails, returnOrder
  catalog.ts, catalog-schemas.ts   # catalog lookups and their input schemas, shared by tools and WebMCP
  admin-tools.ts               # admin-only tools: back-office data and the sandbox bash tool
  admin-agent.ts               # admin message types
  admin-session.ts             # server-side admin cookie check for the admin API routes
  sandbox.ts                   # the admin agent's named, persistent Vercel Sandbox
  chat-stream.ts               # shared "resume a run's stream" handler
  webmcp-actions.ts            # server actions behind the WebMCP tools
  workflows/
    chat-flow.ts               # shopping conversation as a durable workflow
    admin-chat-flow.ts         # admin conversation as a durable workflow, with memory
    return-flow.ts             # order return: one durable step per side effect
components/
  agent-chat.tsx               # shopping chat UI
  agent-product-list.tsx, agent-product-card.tsx   # generative UI for product tools
  admin-agent-chat.tsx, admin-terminal.tsx         # admin chat UI and sandbox command view
  agent-tool-notice.tsx        # progress / error / success line for a tool call
  use-resumable-chat.ts        # useChat over a workflow run, with refresh recovery
  webmcp-tools.tsx             # registers WebMCP tools in browsers that support them
  ai-elements/                 # AI Elements chat components
docs/
  webmcp-and-external-assistants.md   # the WebMCP extra, and extending to ChatGPT / Claude
```

## The agents

Both agents use the AI SDK's `WorkflowAgent`, run inside a Vercel Workflow, and call models through Vercel AI Gateway. The model id is one constant, `MODEL` in `lib/agent.ts`.

### Shopping agent

- **Scope**: products and order returns only. Product and order facts must come from a tool result; unrelated requests are redirected to the store.
- **Tools** (`lib/tools.ts`): `searchProducts` (text and category), `getAllCategories` (categories are discovered from store data, not hardcoded), `getProductDetails` (description, price, images, tags, live stock), `returnOrder`.
- **Generative UI**: search results render as a list of product rows with image, name, formatted price and a link to the product page; product details render as a card. Every tool part shows a progress state and an explained failure state.
- **Returns**: `returnOrder` looks the order up first, so an unknown order fails in the chat. It then starts `returnFlow` and returns immediately. The flow notifies the customer, pre-authorizes the refund and files the return as three separate steps, so a retry of a failed filing does not repeat the notification or the pre-authorization.
- **Durability**: each model call and each tool call is a workflow step. Temporary store API failures (network, 429, 5xx) are retried by the step; a definite failure, or one that outlasts the retries, is reported to the model as `{ error }` so it never describes a failed action as successful.
- **Recovery**: the chat stores the active run id and the finished messages in `sessionStorage`. After a refresh it restores the conversation and re-attaches to the run's stream, which replays from the start, so the reply continues without duplicates and without starting the task again.

### Store admin agent

- **Separate from the shopping agent**: its own route, workflow, tools module, chat component and storage key. The admin routes sit under `/admin/api`, so the existing login cookie and `proxy.ts` guard them, and each route also checks the cookie itself.
- **Read-only store access**: `getSupportTickets`, `getReturnsHistory`, `getInventoryStock`, `getSalesAnalytics`, plus the catalog search and category tools to resolve product names to ids. There is no tool that changes store data.
- **Sandbox computation**: every data tool writes its full result to a JSON file in a Vercel Sandbox and shows the model a preview. The `bash` tool runs commands there, and the instructions require all arithmetic, rankings and joins to be done with `python3` over those files. The chat shows each command, its output, and running and failed states.
- **Memory**: `memories.md` in the same sandbox. Application code reads it at the start of every conversation turn and puts it in the instructions; the agent appends to it with `bash`. Only preferences, corrections and business context are saved, never store figures, which are always fetched fresh.

### WebMCP (extra, not part of the assignment)

`components/webmcp-tools.tsx` registers five tools with `document.modelContext` on storefront pages: `search_products`, `get_categories` and `get_product_details` (read-only), plus `add_to_cart` and `remove_from_cart`. An AI agent running in the visitor's browser can call them instead of scraping the page. The catalog tools reuse the shopping agent's lookups and the cart tools reuse the storefront's cart actions, all through validated server actions. A cart change opens the cart so the shopper sees it. WebMCP is a draft standard: in Chrome it needs `chrome://flags/#enable-webmcp-testing` or the origin trial, and in browsers without it the component does nothing.

The tools, how to try them, what it would take to reach shoppers inside ChatGPT or Claude through a remote MCP server, and the known limitations of both are in [docs/webmcp-and-external-assistants.md](docs/webmcp-and-external-assistants.md).

## How it works

### Storefront & data layer

`lib/api.ts` is a typed `fetch` wrapper that talks to the live Swag Store API and injects the `BYPASS_SECRET`. It's server-only by convention. Read endpoints use ISR (`next: { revalidate: 300, tags: [...] }`); stock checks and all cart endpoints use `cache: 'no-store'`. Cart mutations run as Server Actions and call `revalidateTag('cart')`.

The cart UUID issued by the API is stored in an `httpOnly` `cart_token` cookie (`lib/cart-token.ts`). `components/cart-provider.tsx` hydrates the cart on the client at mount and uses `useOptimistic` for snappy updates, so the root layout can stay synchronous and routes can render statically.

Render modes: `/` is **static** (`force-static`, `revalidate = 60`), `/products/[param]` is **SSG** (`generateStaticParams` + `generateMetadata`), and `/search` is **dynamic** (it reads `searchParams`).

### Admin access

`/admin` is gated behind `/admin/login` with a simple demo cookie set by `lib/admin-actions.ts` and checked by `proxy.ts`. This is demo-grade auth from the starter, kept as provided.

## Deployment

Deploys to [Vercel](https://vercel.com). In the project's environment variables set `BYPASS_SECRET` and `API_BASE_URL`. AI Gateway, Workflows and Sandbox authenticate through the project automatically. `images.remotePatterns` in `next.config.mjs` is whitelisted for the Vercel Blob hosts the API serves product images from — add hostnames there if the API starts returning images from a new domain.
