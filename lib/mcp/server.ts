import { createMcpHandler } from 'mcp-handler';
import { registerReadTools } from '@/lib/mcp/read-tools';
import type { ToolCaller } from '@/lib/mcp/run-tool';

/** Built per request, so every tool is bound to the caller its token names. */
export const handleMcpRequest = (request: Request, caller: ToolCaller): Promise<Response> =>
  createMcpHandler((server) => registerReadTools(server, caller), {
    serverInfo: { name: 'Track a Loonie', version: '1.0.0' },
  })(request);
