import { tool } from "ai";
import { z } from "zod";
import { getStepMetadata } from "workflow";
import { start } from "workflow/api";
import { ApiRequestError, getOrder } from "@/lib/api";
import { listCategories, productDetails, searchCatalog } from "@/lib/catalog";
import { productInput, searchInput } from "@/lib/catalog-schemas";
import { returnFlow } from "@/lib/workflows/return-flow";

// Every tool returns either its data or `{ error }`, so the model and the UI can tell a failure
// from an empty result. Only messages written by the store API are passed on; anything else is
// replaced by a fixed sentence so internals never reach the chat.
export function toolError(err: unknown, fallback: string) {
  // A failure that may be temporary (network, rate limit, server error) is rethrown so the
  // workflow retries the step. Once the attempts are used up, or when the answer is definite
  // (such as "not found"), the agent is told what happened instead.
  if (err instanceof ApiRequestError && (err.status === 0 || err.status === 429 || err.status >= 500)) {
    const { attempt, maxAttempts } = getStepMetadata();
    if (attempt < maxAttempts) throw err;
    return { error: fallback };
  }
  return { error: err instanceof ApiRequestError ? err.message : fallback };
}

// `"use step"` makes each execute a durable workflow step: retried on transient failure and
// cached, so replaying the conversation workflow never repeats a finished call.

export const searchProducts = tool({
  description: `Search the Ship It Shop product catalog. Use this whenever the shopper asks what the store sells, looks for a kind of product, or wants recommendations. Call it with no arguments to browse the whole catalog. Returns summary fields only; use getProductDetails for one specific product.`,
  inputSchema: searchInput,
  execute: async (input) => {
    "use step";
    try {
      return await searchCatalog(input);
    } catch (err) {
      return toolError(err, "The product catalog could not be reached. Please try again.");
    }
  },
});

export const getAllCategories = tool({
  description: `List every product category in Ship It Shop with its slug and product count. Use this before filtering searchProducts by category, and when the shopper asks what kinds of products exist.`,
  inputSchema: z.object({}),
  execute: async () => {
    "use step";
    try {
      return await listCategories();
    } catch (err) {
      return toolError(err, "The category list could not be reached. Please try again.");
    }
  },
});

export const getProductDetails = tool({
  description: `Get the full details of one product: description, price, all images, tags and live stock. Use this when the shopper asks about a specific item or whether it is available. Takes the product id or slug from searchProducts.`,
  inputSchema: productInput,
  execute: async (input) => {
    "use step";
    try {
      return await productDetails(input);
    } catch (err) {
      return toolError(err, "The product could not be looked up. Please try again.");
    }
  },
});

export const returnOrder = tool({
  description: `File a return for one of the shopper's past orders. Needs the order ID and the shopper's reason; ask for whichever is missing before calling. Returns as soon as the return is filed for processing.`,
  inputSchema: z.object({
    orderId: z.string().trim().min(1).max(50).describe("The order ID the shopper wants to return."),
    reason: z.string().trim().min(10).max(500).describe("Why the shopper is returning the order, in their words."),
  }),
  execute: async ({ orderId, reason }) => {
    "use step";
    try {
      // Look the order up before acknowledging anything: an unknown order must fail here, in the
      // chat, not minutes later inside a background run nobody is watching.
      const order = await getOrder(orderId);
      // The slow, failure-prone part runs as its own durable workflow so the chat is not blocked.
      const run = await start(returnFlow, [order, reason]);
      return { orderId: order.id, runId: run.runId, itemCount: order.items.length, total: order.total, currency: order.currency };
    } catch (err) {
      return toolError(err, "The return could not be filed. Please try again.");
    }
  },
});

export const shoppingTools = { searchProducts, getAllCategories, getProductDetails, returnOrder };
