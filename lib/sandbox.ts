import { Sandbox } from "@vercel/sandbox";

// One named, persistent sandbox for the admin agent. Its filesystem is snapshotted when it stops
// and restored on the next use, which is what lets memory and saved scripts outlive a conversation.
export const SANDBOX_NAME = "admin-agent-sandbox";
export const MEMORY_FILE = "memories.md";

export async function getAdminSandbox() {
  try {
    return await Sandbox.get({ name: SANDBOX_NAME });
  } catch {
    // First use: no sandbox with this name exists yet.
    return Sandbox.create({
      name: SANDBOX_NAME,
      snapshotExpiration: 7 * 24 * 60 * 60 * 1000, // keep the snapshot for 7 days
      timeout: 45 * 60 * 1000, // stop after 45 idle minutes
    });
  }
}
