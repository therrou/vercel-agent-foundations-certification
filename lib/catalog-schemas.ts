import { z } from "zod";

// Input shapes for catalog lookups. No server imports here: the shopping agent's tools, the
// server actions and the browser-side WebMCP tools all describe their inputs from these.
export const searchInput = z.object({
  query: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe(
      `Free-text search for a specific name or feature, e.g. "enamel pin" or "insulated". For a kind of product such as bags, hats or mugs, leave this out and set category instead. Omit both to browse everything.`,
    ),
  category: z
    .string()
    .trim()
    .max(50)
    .optional()
    .describe(`Category slug to filter by. Must be a slug from the category list; never guess one.`),
});

export const productInput = z.object({
  productId: z.string().trim().min(1).max(100).describe(`The product's id or slug, exactly as returned by a product search.`),
});

export const addToCartInput = z.object({
  productId: z.string().trim().min(1).max(100).describe(`The product's id, e.g. "beanie_001", as returned by a product search.`),
  quantity: z.number().int().min(1).max(20).default(1).describe("How many to add. Defaults to 1."),
});

export const removeFromCartInput = z.object({
  productId: z.string().trim().min(1).max(100).describe("The id or slug of a product that is in the cart."),
});
