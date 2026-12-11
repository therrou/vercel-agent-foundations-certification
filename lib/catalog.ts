import type { z } from "zod";
import { getCategories, getProductById, getProductStock, getProducts } from "@/lib/api";
import type { productInput, searchInput } from "@/lib/catalog-schemas";

// Catalog lookups shared by the shopping agent's tools and the WebMCP server actions, so both
// return the same shapes. Server-only (the store API helper reads the access secret). These
// throw on failure; each caller decides how to report it.

export async function searchCatalog({ query, category }: z.infer<typeof searchInput>) {
  const products = await getProducts({ search: query || undefined, category: category || undefined, limit: 12 });
  return {
    count: products.length,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      image: p.images[0] ?? null,
      price: p.price,
      currency: p.currency,
      category: p.category,
    })),
  };
}

export async function listCategories() {
  const categories = await getCategories();
  return {
    count: categories.length,
    categories: categories.map((c) => ({ slug: c.slug, name: c.name, productCount: c.productCount })),
  };
}

export async function productDetails({ productId }: z.infer<typeof productInput>) {
  // Stock is a separate live endpoint; if it fails the product is still worth showing.
  const [product, stock] = await Promise.all([getProductById(productId), getProductStock(productId).catch(() => null)]);
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    price: product.price,
    currency: product.currency,
    category: product.category,
    images: product.images,
    tags: product.tags,
    stock: stock && { units: stock.stock, inStock: stock.inStock, lowStock: stock.lowStock },
  };
}
