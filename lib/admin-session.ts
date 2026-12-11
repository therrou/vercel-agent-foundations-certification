import { cookies } from "next/headers";
import { ADMIN_COOKIE_NAME, ADMIN_PASSWORD } from "@/lib/admin-auth";

// The admin agent's routes live under /admin/api so the starter's login cookie (scoped to /admin)
// reaches them and proxy.ts guards them like the admin pages. They still check the cookie
// themselves: the agent can run commands, so it must not depend on one matcher staying correct.
export async function isAdmin() {
  return (await cookies()).get(ADMIN_COOKIE_NAME)?.value === ADMIN_PASSWORD;
}
