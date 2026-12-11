import { WorkflowAgent, type ModelCallStreamPart } from "@ai-sdk/workflow";
import { convertToModelMessages, type UIMessage } from "ai";
import { getWritable } from "workflow";
import { MODEL, SHOPPING_INSTRUCTIONS } from "@/lib/agent";
import { shoppingTools } from "@/lib/tools";

// The whole agent loop runs inside a workflow: each model call and each tool call is a durable
// step, and the reply is written to the run's stream so a client can re-attach to it later.
export async function chatFlow(messages: UIMessage[]) {
  "use workflow";

  const agent = new WorkflowAgent({ model: MODEL, instructions: SHOPPING_INSTRUCTIONS, tools: shoppingTools });

  await agent.stream({
    messages: await convertToModelMessages(messages),
    writable: getWritable<ModelCallStreamPart>(),
  });
}
