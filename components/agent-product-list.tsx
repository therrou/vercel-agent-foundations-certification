import Image from "next/image";
import Link from "next/link";
import type { SearchProductsInvocation } from "@/lib/agent";
import { formatPrice } from "@/lib/format";
import { ToolNotice } from "./agent-tool-notice";

export function AgentProductList({ invocation }: { invocation: SearchProductsInvocation }) {
  if (invocation.state === "input-streaming" || invocation.state === "input-available") {
    const { query, category } = invocation.input ?? {};
    return <ToolNotice tone="progress">Searching{query ? ` for "${query}"` : category ? ` in ${category}` : " the catalog"}…</ToolNotice>;
  }
  if (invocation.state !== "output-available") {
    return <ToolNotice tone="error">The product search failed.</ToolNotice>;
  }

  const output = invocation.output;
  if ("error" in output) return <ToolNotice tone="error">{output.error}</ToolNotice>;
  if (output.count === 0) return <ToolNotice tone="success">No products matched that search.</ToolNotice>;

  return (
    <ul aria-label="Matching products" className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
      {output.products.map((product) => (
        <li key={product.id}>
          <Link href={`/products/${product.slug}`} className="flex items-center gap-3 p-3 transition-colors hover:bg-secondary/50">
            <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-secondary">
              {/* Decorative: the product name is right next to it. */}
              {product.image && <Image src={product.image} alt="" fill sizes="56px" className="object-cover" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{product.name}</p>
              <p className="text-xs text-muted-foreground">{formatPrice(product.price, product.currency)}</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
