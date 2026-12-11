import { resumeRunStream } from "@/lib/chat-stream";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return resumeRunStream(request, (await params).id, "chatFlow");
}
