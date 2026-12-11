import { cn } from "@/lib/utils";

// One-line status for a tool call: what is happening, that it failed, or that it worked.
export function ToolNotice({ tone, children }: { tone: "progress" | "error" | "success"; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border p-3 text-sm",
        tone === "progress" && "animate-pulse border-border bg-card text-muted-foreground",
        tone === "error" && "border-destructive/30 bg-destructive/5 text-destructive",
        tone === "success" && "border-border bg-card text-foreground",
      )}
    >
      {children}
    </div>
  );
}
