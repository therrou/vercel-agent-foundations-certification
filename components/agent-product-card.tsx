import Image from "next/image";
import Link from "next/link";
import type { ProductDetailsInvocation } from "@/lib/agent";
import { formatPrice } from "@/lib/format";
import { ToolNotice } from "./agent-tool-notice";

export function AgentProductCard({ invocation }: { invocation: ProductDetailsInvocation }) {
  if (invocation.state === "input-streaming" || invocation.state === "input-available") {
    return <ToolNotice tone="progress">Looking up product details…</ToolNotice>;
  }
  if (invocation.state !== "output-available") {
    return <ToolNotice tone="error">The product lookup failed.</ToolNotice>;
  }

  const product = invocation.output;
  if ("error" in product) return <ToolNotice tone="error">{product.error}</ToolNotice>;

  const [image, ...moreImages] = product.images;
  const stock = product.stock;

  return (
    <article aria-label={product.name} className="overflow-hidden rounded-lg border border-border bg-card">
      {image && (
        <div className="relative aspect-4/3 bg-secondary">
          <Image src={image} alt={product.name} fill sizes="(min-width: 768px) 320px, 100vw" className="object-cover" />
        </div>
      )}
      {moreImages.length > 0 && (
        <div className="flex gap-2 overflow-x-auto p-2">
          {moreImages.map((src, i) => (
            <div key={src} className="relative size-12 shrink-0 overflow-hidden rounded-md bg-secondary">
              <Image src={src} alt={`${product.name}, view ${i + 2}`} fill sizes="48px" className="object-cover" />
            </div>
          ))}
        </div>
      )}
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-semibold">{product.name}</h3>
          <p className="shrink-0 text-sm font-medium">{formatPrice(product.price, product.currency)}</p>
        </div>
        <p className="text-xs">
          {stock === null ? (
            <span className="text-muted-foreground">Availability could not be checked</span>
          ) : !stock.inStock ? (
            <span className="text-destructive">Out of stock</span>
          ) : stock.lowStock ? (
            <span>Low stock: {stock.units} left</span>
          ) : (
            <span>In stock: {stock.units} available</span>
          )}
        </p>
        <p className="text-sm text-muted-foreground">{product.description}</p>
        {product.tags.length > 0 && (
          <ul aria-label="Tags" className="flex flex-wrap gap-1">
            {product.tags.slice(0, 6).map((tag) => (
              <li key={tag} className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                {tag}
              </li>
            ))}
          </ul>
        )}
        <Link href={`/products/${product.slug}`} className="inline-flex text-sm font-medium underline-offset-4 hover:underline">
          View product page →
        </Link>
      </div>
    </article>
  );
}
