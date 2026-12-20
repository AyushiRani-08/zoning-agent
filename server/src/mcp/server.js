/**
 * Model Context Protocol (MCP) Server for Zoning Feasibility Agent
 *
 * Exposes zoning feasibility, bylaw Q&A, coverage registry, and survey lookup
 * over JSON-RPC 2.0 (stdio transport) so AI assistants can call them directly.
 */

const readline = require('readline');
const { runStudy } = require('../services/feasibility/calculator');
const { loadStatePack } = require('../services/zoning/statePackLoader');
const { answerBylawQuestion } = require('../services/agent/bylawQa');
const { getCoverageRegistry } = require('../services/zoning/coverageRegistry');
const { lookupSurveyNumber } = require('../services/zoning/parcelLookup');

const MCP_TOOLS = [
  {
    name: 'evaluate_zoning_feasibility',
    description: 'Evaluate land-use feasibility, setbacks, FSI/FAR, and warehouse engineering parameters for a GeoJSON Polygon.',
    inputSchema: {
      type: 'object',
      required: ['plot', 'intendedUse', 'stateSlug', 'zoneCode'],
      properties: {
        stateSlug: { type: 'string', description: 'State pack slug (e.g. tamil-nadu, maharashtra)' },
        zoneCode: { type: 'string', description: 'Target zone code (e.g. IND-1, MH-IND-1)' },
        intendedUse: { type: 'string' },
        roadWidthM: { type: 'number' },
        clearHeightM: { type: 'number' },
        plot: { type: 'object' },
      },
    },
  },
  {
    name: 'ask_bylaw_qa',
    description: 'Ask a zoning or building bylaw question and receive a clause-cited answer.',
    inputSchema: {
      type: 'object',
      required: ['question'],
      properties: {
        question: { type: 'string' },
        region: { type: 'string' },
      },
    },
  },
  {
    name: 'get_coverage_registry',
    description: 'List all states/jurisdictions and whether their zoning coverage is verified, draft, or unavailable.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'lookup_survey_parcel',
    description: 'Resolve an Indian state + survey number to an indicative GeoJSON parcel.',
    inputSchema: {
      type: 'object',
      required: ['state', 'surveyNo'],
      properties: {
        state: { type: 'string' },
        district: { type: 'string' },
        surveyNo: { type: 'string' },
      },
    },
  },
];

async function executeMcpTool(name, args = {}) {
  switch (name) {
    case 'evaluate_zoning_feasibility': {
      const pack = loadStatePack(args.stateSlug || 'tamil-nadu');
      const rule = pack.rules.find((r) => r.zoneCode === (args.zoneCode || 'IND-1')) || pack.rules[0];
      return runStudy(args.plot, args.intendedUse || 'warehouse', rule, {
        roadWidthM: args.roadWidthM,
        clearHeightM: args.clearHeightM,
      });
    }
    case 'ask_bylaw_qa':
      return answerBylawQuestion({ question: args.question, region: args.region });
    case 'get_coverage_registry':
      return { coverage: await getCoverageRegistry() };
    case 'lookup_survey_parcel':
      return lookupSurveyNumber(args);
    default:
      throw new Error(`Unknown MCP tool: ${name}`);
  }
}

async function handleMcpRequest(msg) {
  const { id, method, params } = msg || {};
  try {
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'zoning-feasibility-agent-mcp', version: '1.0.0' },
          capabilities: { tools: {} },
        },
      };
    }

    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
    }

    if (method === 'tools/call') {
      const output = await executeMcpTool(params?.name, params?.arguments);
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(output, null, 2) }],
        },
      };
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    };
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32000, message: err.message },
    };
  }
}

if (require.main === module) {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', async (line) => {
    if (!line.trim()) return;
    try {
      const req = JSON.parse(line);
      if (req.id === undefined) return; // Notification
      const res = await handleMcpRequest(req);
      process.stdout.write(`${JSON.stringify(res)}\n`);
    } catch {
      process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
    }
  });
}

module.exports = { MCP_TOOLS, executeMcpTool, handleMcpRequest };
