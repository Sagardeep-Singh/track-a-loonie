import { randomUUID } from 'node:crypto';
import type { CallToolResult } from '@modelcontextprotocol/server';
import { appBaseUrl } from '@/lib/http/appUrl';
import { ServiceValidationError } from '@/lib/services/common';
import { isConnectionActive } from '@/lib/services/connectedApps';
import { hasFeature } from '@/lib/services/entitlements';
import { checkRateLimit, RateLimitedError } from '@/lib/services/rateLimit';

/** Who is calling, from the verified access token and never from tool input. */
export type ToolCaller = { userId: string; clientId: string };

const READ_LIMIT = 120;
const READ_WINDOW_MS = 60 * 1000;
/** Claude cuts off longer results, so a tool asks for a narrower request instead. */
const MAX_RESULT_CHARS = 60_000;

const textResult = (text: string): CallToolResult => ({ content: [{ type: 'text', text }] });

/** A failure Claude can read and act on, as opposed to a protocol error. */
const failure = (text: string): CallToolResult => ({ ...textResult(text), isError: true });

const run = async (caller: ToolCaller, load: () => Promise<unknown>): Promise<CallToolResult> => {
  if (!(await isConnectionActive(caller.userId, caller.clientId))) {
    return failure("This connection was removed. Reconnect it in Claude's connector settings.");
  }
  if (!(await hasFeature(caller.userId, 'aiConnector'))) {
    return failure(`The Claude connector is part of Plus. Upgrade at ${appBaseUrl()}/upgrade.`);
  }
  await checkRateLimit('mcp-read:user', caller.userId, READ_LIMIT, READ_WINDOW_MS);

  const text = JSON.stringify(await load());
  return text.length > MAX_RESULT_CHARS
    ? failure('That result is too large. Ask for fewer rows or a shorter period.')
    : textResult(text);
};

/** Logged without the message, which can echo a payee or an amount. */
const describeError = (error: unknown): string => {
  if (!(error instanceof Error)) return 'unknown';
  return 'code' in error && typeof error.code === 'string'
    ? `${error.name} ${error.code}`
    : error.name;
};

const toFailure = (error: unknown, tool: string): CallToolResult => {
  if (error instanceof ServiceValidationError) return failure(error.message);
  if (error instanceof RateLimitedError) {
    const minutes = Math.ceil(error.retryAfterMs / 60_000);
    return failure(
      `Too many requests. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
    );
  }
  const reference = randomUUID();
  console.error(`[mcp] tool=${tool} reference=${reference} error=${describeError(error)}`);
  return failure(`Something went wrong on our end. Reference: ${reference}`);
};

/**
 * Every tool runs through here: the app is still connected, the plan includes
 * the connector, and the caller is under the rate limit, in that order. Logs
 * who called what, never the input or the result.
 */
export const runTool = async (
  caller: ToolCaller,
  tool: string,
  load: () => Promise<unknown>,
): Promise<CallToolResult> => {
  const startedAt = Date.now();
  const result = await run(caller, load).catch((error: unknown) => toFailure(error, tool));
  console.info(
    `[mcp] tool=${tool} user=${caller.userId} client=${caller.clientId} ms=${Date.now() - startedAt} outcome=${result.isError ? 'error' : 'ok'}`,
  );
  return result;
};
