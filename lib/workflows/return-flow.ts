import { FatalError } from "workflow";
import { ApiRequestError, createReturn, notifyReturnInProcess, preauthorizeRefund } from "@/lib/api";
import type { Order } from "@/lib/types";

// One step per side effect. A step that succeeded is cached, so when filing fails and retries,
// the customer is not notified again and the refund is not pre-authorized again.
export async function returnFlow(order: Order, reason: string) {
  "use workflow";

  await notifyStep(order.id);
  await preauthorizeStep(order.id);
  const returnId = await fileReturnStep(order, reason);

  return { orderId: order.id, returnId };
}

// Retrying cannot fix a request the API rejected as invalid, so those fail the run immediately.
function failFastOnClientError(err: unknown): never {
  if (err instanceof ApiRequestError && err.status >= 400 && err.status < 500 && err.status !== 429) {
    throw new FatalError(err.message);
  }
  throw err;
}

async function notifyStep(orderId: string) {
  "use step";
  await notifyReturnInProcess(orderId);
}

async function preauthorizeStep(orderId: string) {
  "use step";
  await preauthorizeRefund(orderId).catch(failFastOnClientError);
}

async function fileReturnStep(order: Order, reason: string) {
  "use step";
  const filed = await createReturn({
    orderId: order.id,
    items: order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
    reason,
  }).catch(failFastOnClientError);
  return filed.id;
}
