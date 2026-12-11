import { isAdmin } from "@/lib/admin-session";
import { resumeRunStream } from "@/lib/chat-stream";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return resumeRunStream(request, (await params).id, "adminChatFlow");
}
