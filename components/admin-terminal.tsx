import { SquareTerminal } from "lucide-react";
import type { BashInvocation } from "@/lib/admin-agent";

// Shows what the agent ran in the sandbox and what came back, including running and failed states.
export function AdminTerminal({ invocation }: { invocation: BashInvocation }) {
  const running = invocation.state === "input-streaming" || invocation.state === "input-available";
  const output = invocation.state === "output-available" ? invocation.output : null;
  const failed =
    (!running && !output) || (output !== null && ("error" in output || output.exitCode !== 0));
  const label = running ? "Running…" : failed ? "Failed" : "Done";

  return (
    <figure className="overflow-hidden rounded-lg border border-neutral-800 bg-neutral-900 font-mono text-xs">
      <figcaption className="flex items-center gap-2 border-b border-neutral-800 bg-neutral-800/50 px-3 py-2 text-neutral-300">
        <SquareTerminal className="size-4" aria-hidden="true" />
        <span>Sandbox command</span>
        <span role="status" className={failed ? "ml-auto text-red-400" : "ml-auto text-neutral-400"}>
          {label}
          {output && "exitCode" in output && output.exitCode !== 0 ? ` (exit ${output.exitCode})` : ""}
        </span>
      </figcaption>
      <div className="max-h-80 space-y-2 overflow-auto px-3 py-2">
        <pre className="whitespace-pre-wrap break-words text-neutral-100">$ {invocation.input?.command}</pre>
        {running && <span className="animate-pulse text-neutral-500" aria-hidden="true">▊</span>}
        {output && "error" in output && <pre className="whitespace-pre-wrap text-red-400">{output.error}</pre>}
        {output && "stdout" in output && output.stdout && (
          <pre className="whitespace-pre-wrap break-words text-neutral-300">{output.stdout}</pre>
        )}
        {output && "stderr" in output && output.stderr && (
          <pre className="whitespace-pre-wrap break-words text-red-400">{output.stderr}</pre>
        )}
        {!running && !output && <pre className="whitespace-pre-wrap text-red-400">The command could not be run.</pre>}
      </div>
    </figure>
  );
}
