import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './createServer';

// stdout carries the protocol; anything diagnostic must go to stderr.
createServer()
  .connect(new StdioServerTransport())
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
