# WebMCP tools, and reaching shoppers in ChatGPT and Claude

This is an extra on top of the certification assignment. Part 1 describes what is built: five WebMCP tools on the storefront. Part 2 describes what it would take to let someone shop from ChatGPT or Claude, which is **not built**, and Part 3 lists the known limitations of both.

External facts in this document were checked against the linked sources on 2026-12-11. WebMCP and both assistants' connector features are changing quickly, so re-check before relying on them.

## Part 1: WebMCP tools (built)

### What it is

WebMCP is a draft browser standard. A web page declares tools, with a name, a description and an input schema, and an AI agent running **in the visitor's browser** can call them. Without it, a browser agent has to read the page and click through it like a person would.

The page plays the role of the server and the browser's agent is the client. Nothing is exposed to the internet beyond what the site already serves.

### The tools

Three read the catalog and are marked with `readOnlyHint`. Two change the shopper's cart.

| Tool | Input | Returns |
| --- | --- | --- |
| `search_products` | `query` (optional text), `category` (optional slug) | Up to 12 products: id, name, slug, price in integer cents, currency, category, image URL |
| `get_categories` | none | Every category: slug, name, product count |
| `get_product_details` | `productId` (id or slug) | Description, price, images, tags, and live stock (`units`, `inStock`, `lowStock`), or `null` stock if it could not be checked |
| `add_to_cart` | `productId` (id), `quantity` (1 to 20, default 1) | The updated cart: total items, subtotal in cents, and each line |
| `remove_from_cart` | `productId` (id or slug of a product in the cart) | The updated cart, or an error if the product is not in the cart |

On failure each tool returns `{ "error": "..." }` instead of data.

The cart tools act on the shopper's own cart, the one identified by the cookie in their browser, through the same server actions as the site's buttons. After a change the page updates the cart and opens it, so the shopper always sees what an agent did on their behalf. Neither tool can place an order: the store has no checkout.

### How it works

```
Browser agent ──calls──▶ tool registered by components/webmcp-tools.tsx   (in the page)
                            │ server action
                            ▼
                         lib/webmcp-actions.ts   validates input with zod       (on the server)
                            │
                            ▼
                         lib/catalog.ts          same lookups the shopping agent uses
                            │
                            ▼
                         lib/api.ts              store API, access secret stays here
```

- `components/webmcp-tools.tsx` is mounted in the storefront layout. It registers the tools with `document.modelContext.registerTool()` and unregisters them through an `AbortSignal` when the layout unmounts. In a browser without WebMCP it does nothing.
- The tool input schemas are generated from the zod schemas in `lib/catalog-schemas.ts`, which the shopping agent's tools also use, so the two cannot drift apart.
- Server actions are public endpoints, so `lib/webmcp-actions.ts` validates every input again on the server. It exposes only what a visitor can already do on the storefront: read the catalog and change their own cart.
- `remove_from_cart` checks the cart first, so it never reports removing something that was not there.
- Returns are deliberately not exposed. Filing one is not reversible from the page, and the store API does not check who owns an order.

### Trying it

1. Use Chrome 149 or later. Open `chrome://flags/#enable-webmcp-testing`, set it to Enabled and relaunch. (The alternative for a deployed site is Chrome's WebMCP origin trial.)
2. Open the storefront and run this in the DevTools console:

   ```js
   const tools = await document.modelContext.getTools();
   tools.map((t) => t.name); // the five tools above
   await document.modelContext.executeTool(
     tools.find((t) => t.name === "search_products"),
     { category: "hats" },
   );
   await document.modelContext.executeTool(
     tools.find((t) => t.name === "add_to_cart"),
     { productId: "beanie_001", quantity: 2 },
   ); // the cart opens with two beanies
   ```

   The tools are also listed in DevTools under Application.

3. For a real agent, Chrome's docs point to the "Model Context Tool Inspector" extension.

Tested on 2026-12-11 in Chrome 159 with the flag enabled, against the local dev server: all five tools were listed by `getTools()` and called with `executeTool()`, including the failure cases (unknown product, invalid quantity, removing a product that is not in the cart). It has not been tried with a real browser agent, in a production build, or in any other browser.

## Part 2: Shopping from ChatGPT or Claude (not built)

### Why WebMCP does not get us there

WebMCP tools exist only inside an open browser tab, for an agent in that browser. ChatGPT and Claude never open the storefront. They connect, from their own servers, to a **remote MCP server**: an HTTPS endpoint that speaks the Model Context Protocol. So reaching them needs a second, server-side entry point.

The catalog logic is already separated for this. `lib/catalog.ts` and `lib/catalog-schemas.ts` have no dependency on the chat, on workflows or on the browser.

### What would be added

1. **An MCP endpoint.** Vercel's guide uses the `mcp-handler` package (v2) in a route at `app/api/mcp/route.ts`, served over the Streamable HTTP transport. An untested sketch, to show the size of the work; check the Vercel guide for the exact `registerTool` signature before using it:

   ```ts
   // app/api/mcp/route.ts (sketch, not in the repo)
   import { createMcpHandler } from "mcp-handler";
   import { searchCatalog } from "@/lib/catalog";
   import { searchInput } from "@/lib/catalog-schemas";

   const handler = createMcpHandler((server) => {
     server.registerTool(
       "search_products",
       { description: "Search the Ship It Shop catalog.", inputSchema: searchInput, annotations: { readOnlyHint: true } },
       async (input) => ({ content: [{ type: "text", text: JSON.stringify(await searchCatalog(input)) }] }),
     );
     // get_categories and get_product_details follow the same pattern.
   });

   export { handler as GET, handler as POST };
   ```

2. **A deployment.** Both assistants connect from their own infrastructure, so the endpoint must be on the deployed site. `localhost` does not work.
3. **Each user connects it once.**
   - ChatGPT: ChatGPT Plugins, then "Add custom MCP server", then "Create as a plugin".
   - Claude (claude.ai, Claude Desktop and mobile): Customize > Connectors, then "Add custom connector". On Team and Enterprise plans an Owner adds it in the organization settings.
4. **Optional: product cards in the conversation.** The "MCP Apps" extension lets a tool result point to an HTML resource that the assistant renders in a sandboxed iframe. That is how search results could appear as cards rather than text.
5. **Optional: a public listing.** Both vendors have a directory with a review process, so users would not need to paste a URL.

With only steps 1 to 3, a shopper could ask either assistant what the shop sells, compare products, check live stock, and follow a link to the product page to buy.

## Part 3: Known limitations

### Of what is built (WebMCP)

- **Draft standard.** The specification is a community group draft and says it is subject to change. In Chrome it is behind a flag or an origin trial. No other browser was checked.
- **Only while the tab is open.** The tools exist for an agent in the same browser, on a page of this site. They are not reachable from anywhere else.
- **No purchase and no returns.** A browser agent can find products and change the cart, but cannot check out (the store has no checkout) or file a return.
- **Cart changes are not confirmed first.** The page shows the change immediately by opening the cart, but it does not ask before making it. Whether the shopper is asked is up to the browser's agent.
- **Only tested by calling the tools directly**, as noted above, not with a real agent deciding when to use them.

### Of extending to ChatGPT and Claude

- **None of Part 2 exists or has been tested.** The sketch has not been run.
- **The store has no checkout to call.** The demo store API offers a cart but no endpoint that places an order, so "shop directly" can at most mean browse, compare and hand off to the site. Buying inside the assistant would need a real checkout first.
- **Payment is a separate programme, not an MCP feature.** OpenAI documents its own commerce route (product feeds, and "ChatGPT Wallet" where the customer approves the purchase in ChatGPT and the merchant's checkout takes the payment). Its merchant eligibility and regions were not stated on the pages checked. No equivalent was found in the Claude connector documentation that was read.
- **The assistant does not know who the shopper is.** Catalog lookups need no identity, but a cart or a return does. That means OAuth, and `mcp-handler` only verifies tokens: an authorization server has to be provided separately. This project has demo-grade admin auth and no customer accounts at all.
- **Returns are not safe to expose as they are.** The store API files a return for any order ID with no check that the caller owns the order. That is acceptable inside the site's own demo chat, but not on an endpoint anyone's assistant can call.
- **The cart would not be the site's cart.** The storefront keeps the cart token in an `httpOnly` browser cookie. A cart built through an MCP server lives server-side under some other key, so it would not appear when the shopper opens the site unless the two are linked through an account.
- **Write tools need confirmation and honest labels.** ChatGPT's documentation says write actions currently require manual confirmation in the conversation, and its review requires tool annotations such as `readOnlyHint` to match what the tool does. Claude asks the user to approve tool calls.
- **Each user must add the server, and it is flagged as unverified.** ChatGPT says account and workspace policies apply to custom MCP servers. Claude's documentation says Free users are limited to one custom connector and warns that custom connectors are not verified by Anthropic. A public listing removes the manual step but requires passing each vendor's review; OpenAI's also requires identity verification, and timing is not promised.
- **A public endpoint spends our store API quota.** Unlike the WebMCP tools, an MCP endpoint is called by machines at any rate. It would need rate limiting and caching before going public.
- **Product text reaches someone else's model.** Tool results are untrusted input to the assistant. Product names and descriptions would have to be treated as content that could carry injected instructions, and kept free of anything internal.
- **Client limits apply.** Claude's documentation lists about 150,000 characters per tool result and 240 seconds per tool call, and does not support resource subscriptions or sampling.
- **The product cards cannot be reused as they are.** MCP Apps renders plain HTML in an iframe, so the React components in `components/agent-product-*.tsx` would need an HTML counterpart. Client support also varies: the MCP Apps page lists Claude and Claude Desktop among supporting clients but not ChatGPT, while OpenAI's own documentation says ChatGPT renders MCP Apps resources.

## Sources

- WebMCP specification draft: https://webmachinelearning.github.io/webmcp/
- Chrome WebMCP documentation: https://developer.chrome.com/docs/ai/webmcp
- Deploying MCP servers to Vercel (`mcp-handler`): https://vercel.com/docs/mcp/deploy-mcp-servers-to-vercel
- Connecting a custom MCP server to ChatGPT: https://developers.openai.com/plugins/deploy/connect-chatgpt.md
- ChatGPT plugin review requirements: https://developers.openai.com/plugins/deploy/app-review.md
- OpenAI commerce guides: https://developers.openai.com/commerce/
- Claude custom connectors: https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp
- Building Claude connectors: https://claude.com/docs/connectors/building
- MCP architecture and transports: https://modelcontextprotocol.io/docs/learn/architecture
- MCP Apps: https://modelcontextprotocol.io/extensions/apps/overview
