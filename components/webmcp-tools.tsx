"use client";

import { useEffect } from "react";
import { z } from "zod";
import { addToCartInput, productInput, removeFromCartInput, searchInput } from "@/lib/catalog-schemas";
import type { CartWithProducts } from "@/lib/types";
import {
  addToCartToolAction,
  getCategoriesAction,
  getProductDetailsAction,
  removeFromCartToolAction,
  searchProductsAction,
} from "@/lib/webmcp-actions";
import { useCart } from "./cart-provider";

// WebMCP: lets an AI agent running in the visitor's browser use the storefront through declared
// tools instead of reading and clicking the page. The page is the "server"; the browser's agent
// is the client. Draft standard (document.modelContext), so everything here is feature-detected
// and does nothing in browsers without it.
// Spec: https://webmachinelearning.github.io/webmcp/

interface ModelContextTool {
  name: string;
  description: string;
  inputSchema?: object;
  annotations?: { readOnlyHint?: boolean };
  execute: (input: Record<string, unknown>) => Promise<unknown>;
}

interface ModelContext {
  registerTool: (tool: ModelContextTool, options?: { signal?: AbortSignal }) => Promise<void>;
}

const catalogTools: ModelContextTool[] = [
  {
    name: "search_products",
    description:
      "Search the Ship It Shop catalog. Returns up to 12 products with id, name, slug, price in integer cents, currency, category and image URL. Product pages are at /products/<slug>.",
    inputSchema: z.toJSONSchema(searchInput),
    annotations: { readOnlyHint: true },
    execute: (input) => searchProductsAction(input),
  },
  {
    name: "get_categories",
    description: "List every Ship It Shop product category with its slug and product count. Use a slug as the category filter in search_products.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    execute: () => getCategoriesAction(),
  },
  {
    name: "get_product_details",
    description:
      "Get one product's full details: description, price in integer cents, images, tags and live stock (units, inStock, lowStock; null if stock could not be checked).",
    inputSchema: z.toJSONSchema(productInput),
    annotations: { readOnlyHint: true },
    execute: (input) => getProductDetailsAction(input),
  },
];

// What the agent is told about the cart after a change: enough to confirm it, in cents.
const summarize = (cart: CartWithProducts) => ({
  totalItems: cart.totalItems,
  subtotal: cart.subtotal,
  currency: cart.currency,
  items: cart.items.map((i) => ({ productId: i.productId, name: i.product.name, quantity: i.quantity, lineTotal: i.lineTotal })),
});

export function WebMcpTools() {
  const { replaceCart, openCart } = useCart();

  useEffect(() => {
    const modelContext = (document as Document & { modelContext?: ModelContext }).modelContext;
    if (!modelContext) return;

    // A cart change made by an agent is shown straight away: the cart is updated and opened, so
    // the shopper always sees what was done on their behalf. Nothing here can place an order.
    const cartTool = (run: (input: unknown) => Promise<{ cart: CartWithProducts } | { error: string }>) => {
      return async (input: Record<string, unknown>) => {
        const result = await run(input);
        if ("error" in result) return result;
        replaceCart(result.cart);
        openCart();
        return { cart: summarize(result.cart) };
      };
    };

    const tools: ModelContextTool[] = [
      ...catalogTools,
      {
        name: "add_to_cart",
        description:
          "Add a product to the shopper's cart and open the cart so they can see it. Returns the updated cart (amounts in integer cents) or an error. Does not place an order.",
        inputSchema: z.toJSONSchema(addToCartInput),
        execute: cartTool(addToCartToolAction),
      },
      {
        name: "remove_from_cart",
        description:
          "Remove a product from the shopper's cart entirely and open the cart so they can see it. Returns the updated cart or an error if the product is not in the cart.",
        inputSchema: z.toJSONSchema(removeFromCartInput),
        execute: cartTool(removeFromCartToolAction),
      },
    ];

    // Aborting the signal unregisters the tools when the storefront layout unmounts.
    const controller = new AbortController();
    for (const tool of tools) {
      modelContext.registerTool(tool, { signal: controller.signal }).catch((err) => {
        console.warn(`WebMCP tool "${tool.name}" was not registered:`, err);
      });
    }
    return () => controller.abort();
  }, [replaceCart, openCart]);

  return null;
}
