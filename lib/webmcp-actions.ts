"use server";

import { ApiRequestError } from "@/lib/api";
import { listCategories, productDetails, searchCatalog } from "@/lib/catalog";
import { addToCartAction, getCartAction, removeCartItemAction } from "@/lib/cart-actions";
import { addToCartInput, productInput, removeFromCartInput, searchInput } from "@/lib/catalog-schemas";

// Server side of the WebMCP tools (components/webmcp-tools.tsx). Server actions are public
// endpoints, so every input is validated here. They expose only what a visitor can already do
// on the storefront: read the catalog, and change their own cart (the one in their cookie).

async function run<T>(lookup: () => Promise<T>) {
  try {
    return await lookup();
  } catch (err) {
    return { error: err instanceof ApiRequestError ? err.message : "The store could not be reached. Please try again." };
  }
}

export async function searchProductsAction(input: unknown) {
  const parsed = searchInput.safeParse(input ?? {});
  if (!parsed.success) return { error: "Invalid search input." };
  return run(() => searchCatalog(parsed.data));
}

export async function getCategoriesAction() {
  return run(listCategories);
}

export async function getProductDetailsAction(input: unknown) {
  const parsed = productInput.safeParse(input);
  if (!parsed.success) return { error: "A product id or slug is required." };
  return run(() => productDetails(parsed.data));
}

// The cart tools return `{ cart }` so the page can show the change, or `{ error }`. They go
// through the storefront's own cart actions, so they act on the same cart as the site's buttons.

export async function addToCartToolAction(input: unknown) {
  const parsed = addToCartInput.safeParse(input);
  if (!parsed.success) return { error: "A product id and a quantity from 1 to 20 are required." };
  return run(async () => ({ cart: await addToCartAction(parsed.data.productId, parsed.data.quantity) }));
}

export async function removeFromCartToolAction(input: unknown) {
  const parsed = removeFromCartInput.safeParse(input);
  if (!parsed.success) return { error: "A product id or slug is required." };
  return run(async () => {
    // Checked first so "removed" is only ever reported for something that was actually there.
    const { productId } = parsed.data;
    const item = (await getCartAction()).items.find((i) => i.productId === productId || i.product.slug === productId);
    if (!item) return { error: "That product is not in the cart." };
    return { cart: await removeCartItemAction(item.productId) };
  });
}
