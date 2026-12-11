import { tool } from "ai";
import { z } from "zod";
import {
  getBackOfficeReturns,
  getBackOfficeSales,
  getBackOfficeStock,
  getBackOfficeSupportTickets,
} from "@/lib/api";
import { getAdminSandbox } from "@/lib/sandbox";
import { getAllCategories, searchProducts, toolError } from "@/lib/tools";

// Admin-only tools live in their own module so nothing here can be registered on the shopping
// agent by accident. All store access is read-only: there is no tool that changes store data.

const PREVIEW_ROWS = 15;

// Every data tool also writes its complete result into the sandbox. The agent then computes over
// the exact rows with code instead of retyping JSON into a command or doing arithmetic in its head.
async function withDataFile<T>(file: string, rows: T[]) {
  let savedTo: string | null = null;
  try {
    const sandbox = await getAdminSandbox();
    await sandbox.writeFiles([{ path: file, content: Buffer.from(JSON.stringify(rows)) }]);
    savedTo = file;
  } catch {
    // Best effort: without the sandbox the agent can still answer from the preview rows.
  }
  return {
    totalRows: rows.length,
    file: savedTo,
    preview: rows.slice(0, PREVIEW_ROWS),
    previewIsComplete: rows.length <= PREVIEW_ROWS,
  };
}

const from = z
  .string()
  .optional()
  .describe(`Start of the range, YYYY-MM-DD or ISO 8601. Defaults to 30 days before "to".`);
const to = z.string().optional().describe(`End of the range, YYYY-MM-DD or ISO 8601. Defaults to now.`);

export const getSupportTickets = tool({
  description: `List support tickets in a date range, with status, priority, category, assignee (null when unassigned), related order/return and timestamps. Use for queue triage, workload by assignee, and category spikes. History covers roughly the last 180 days. Full result is saved to tickets.json in the sandbox.`,
  inputSchema: z.object({
    from,
    to,
    status: z.enum(["open", "pending", "resolved", "closed"]).optional(),
    priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
    category: z
      .enum(["shipping", "returns", "product_quality", "sizing", "billing", "payment", "account", "other"])
      .optional(),
    assignee: z.string().optional().describe(`Staff username, e.g. "alex". When set, unassigned tickets are excluded.`),
    limit: z.number().int().min(1).max(500).optional().describe("Maximum rows, default 25."),
  }),
  execute: async (params) => {
    "use step";
    try {
      const { data, meta } = await getBackOfficeSupportTickets(params);
      return { ...(await withDataFile("tickets.json", data)), range: meta };
    } catch (err) {
      return toolError(err, "Support tickets could not be fetched.");
    }
  },
});

export const getReturnsHistory = tool({
  description: `List historical returns in a date range: items returned, decision (approved/rejected/needs_info), refund amount in cents, and the related order's id, total and status. Use for return triage, refund audits and return volumes per product. History covers roughly the last 180 days. Full result is saved to returns.json in the sandbox.`,
  inputSchema: z.object({
    from,
    to,
    status: z.enum(["pending", "processing", "completed"]).optional(),
    decision: z.enum(["approved", "rejected", "needs_info"]).optional(),
    limit: z.number().int().min(1).max(500).optional().describe("Maximum rows, default 25. Use 500 for analysis."),
  }),
  execute: async (params) => {
    "use step";
    try {
      const { data, meta } = await getBackOfficeReturns(params);
      return { ...(await withDataFile("returns.json", data)), range: meta };
    } catch (err) {
      return toolError(err, "Returns history could not be fetched.");
    }
  },
});

export const getInventoryStock = tool({
  description: `Current stock per product, sorted by stock ascending so out-of-stock and low-stock items come first. Paginated: check pagination.hasNextPage and request the next page if you need every product. Full page is saved to stock.json in the sandbox.`,
  inputSchema: z.object({
    productIds: z.array(z.string()).optional().describe("Restrict to these product ids."),
    lowStock: z.boolean().optional().describe("true = only items with 1-5 units; false = exclude them."),
    inStock: z.boolean().optional().describe("true = only items with at least one unit; false = only items with zero."),
    page: z.number().int().min(1).optional().describe("1-based page number, default 1."),
    limit: z.number().int().min(1).max(200).optional().describe("Rows per page, default 50, maximum 200."),
  }),
  execute: async (params) => {
    "use step";
    try {
      const { data, meta } = await getBackOfficeStock(params);
      return { ...(await withDataFile("stock.json", data)), pagination: meta.pagination };
    } catch (err) {
      return toolError(err, "Inventory could not be fetched.");
    }
  },
});

export const getSalesAnalytics = tool({
  description: `Sales per product in a date range: unitsSold, ordersCount and revenue in cents, sorted by unitsSold descending, plus totals for the range. Sales data covers roughly the last 180 days. Full result is saved to sales.json in the sandbox.`,
  inputSchema: z.object({
    from,
    to,
    productId: z.string().optional().describe("Restrict to one product id. Fails if the product does not exist."),
  }),
  execute: async (params) => {
    "use step";
    try {
      const { data, meta } = await getBackOfficeSales(params);
      return { ...(await withDataFile("sales.json", data)), summary: meta };
    } catch (err) {
      return toolError(err, "Sales analytics could not be fetched.");
    }
  },
});

const clip = (text: string) => (text.length > 8000 ? `${text.slice(0, 8000)}\n… (output truncated)` : text);

export const bash = tool({
  description: `Run a bash command in the admin sandbox, an isolated Linux machine with python3 (standard library only). The working directory persists between commands and conversations. Use it for all arithmetic, aggregation and joins over the data files, and to append to memories.md.`,
  inputSchema: z.object({
    command: z.string().min(1).max(10_000).describe("The bash command to run."),
  }),
  execute: async ({ command }) => {
    "use step";
    try {
      const sandbox = await getAdminSandbox();
      const result = await sandbox.runCommand("bash", ["-lc", command], { signal: AbortSignal.timeout(120_000) });
      return { exitCode: result.exitCode, stdout: clip(await result.stdout()), stderr: clip(await result.stderr()) };
    } catch {
      // Not rethrown: a command may not be safe to run twice, so retrying is the agent's decision.
      return { error: "The sandbox could not run this command (it may have timed out after 2 minutes)." };
    }
  },
});

export const adminTools = {
  getSupportTickets,
  getReturnsHistory,
  getInventoryStock,
  getSalesAnalytics,
  // Catalog context: resolve product names and categories to ids before joining back-office data.
  searchProducts,
  getAllCategories,
  bash,
};
