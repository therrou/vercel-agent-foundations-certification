import type { InferUITools, UIDataTypes, UIMessage, UIToolInvocation } from "ai";
import type { adminTools } from "@/lib/admin-tools";

// Types only, so the admin chat component can import them without pulling server code into the browser.
export type AdminUIMessage = UIMessage<never, UIDataTypes, InferUITools<typeof adminTools>>;
export type BashInvocation = UIToolInvocation<typeof adminTools.bash>;
