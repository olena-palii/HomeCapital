import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { startProxy } from './proxy';

declare const __HOME_CAPITAL_VERSION__: string;

const at = process.argv.indexOf('--socket');
const socketPath = at >= 0 ? process.argv[at + 1] : undefined;

if (!socketPath) {
  process.stderr.write('Usage: mcp-proxy.mjs --socket <path of the socket of HomeCapital>\n');
  process.exit(2);
}

void startProxy(socketPath, new StdioServerTransport(process.stdin, process.stdout), __HOME_CAPITAL_VERSION__);
