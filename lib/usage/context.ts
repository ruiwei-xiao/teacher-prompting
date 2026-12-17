/**
 * Who pays for the model calls in the current request. Routes call
 * setUsageContext once they know the bot; sendChat reads it to record usage
 * and to enforce the per-account cap.
 */
import { AsyncLocalStorage } from "node:async_hooks";

export type UsageContext = {
  /** The bot owner's user id: the account the usage is billed to. */
  ownerId: string;
  appId?: string;
  /** What the call was for, e.g. "chat", "test-run", "prompt-update". */
  source: string;
};

const storage = new AsyncLocalStorage<UsageContext>();

export function setUsageContext(context: UsageContext | null): void {
  if (context?.ownerId) storage.enterWith(context);
}

export function getUsageContext(): UsageContext | undefined {
  return storage.getStore();
}

export class UsageCapError extends Error {
  constructor(capUsd: number) {
    super(
      `This account has used its $${capUsd.toFixed(2)} AI usage limit, so the bot can't reply right now. Contact the PAICraft team to raise the limit.`
    );
    this.name = "UsageCapError";
  }
}
