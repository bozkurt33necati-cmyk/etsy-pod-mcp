#!/usr/bin/env node
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createServer } from "./server.js";

// stdout carries the MCP protocol; anything else must go to stderr.
serveStdio(createServer);
