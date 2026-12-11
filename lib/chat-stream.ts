import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse } from "ai";
import { getRun } from "workflow/api";

// Re-attaches a client to a chat run and replays its stream from the chunk the client asks for.
// `workflow` pins the route to one workflow, so the public shopping route can never be used to
// read an admin run even if someone learns its id.
export async function resumeRunStream(request: Request, runId: string, workflow: string) {
  const startIndex = Number.parseInt(new URL(request.url).searchParams.get("startIndex") ?? "0", 10);
  try {
    const run = await getRun(runId);
    const name = await run.workflowName;
    if (!name.endsWith(`//${workflow}`)) throw new Error("wrong workflow");
    return createUIMessageStreamResponse({
      stream: run
        .getReadable({ startIndex: 0 })
        .pipeThrough(createModelCallToUIChunkTransform({ uiStartIndex: Number.isNaN(startIndex) ? 0 : startIndex })),
    });
  } catch {
    return Response.json({ error: "Run not found" }, { status: 404 });
  }
}
