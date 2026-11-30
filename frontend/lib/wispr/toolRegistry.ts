import type { Tool } from '@modelcontextprotocol/client';
import { WisprToolDescriptor } from './types';

const WRITE_OR_MUTATING_PREFIXES = [
  'create_',
  'delete_',
  'update_',
  'edit_',
  'remove_',
  'write_',
  'drop_',
  'modify_',
  'send_',
  'post_',
];

/**
 * Classifies an MCP tool discovered from the live Wispr server into functional domain categories.
 */
export function categorizeWisprTool(toolName: string, description = ''): WisprToolDescriptor['category'] {
  const name = toolName.toLowerCase();
  const desc = description.toLowerCase();

  if (name.includes('transcript')) return 'TRANSCRIPTS';
  if (name.includes('scratchpad') || name.includes('note') || desc.includes('scratchpad')) return 'NOTES';
  if (name.includes('calendar') || name.includes('upcoming_meeting')) return 'CALENDAR';
  if (name.includes('meeting') || name.includes('folder') || name.includes('participant') || name.includes('share_link')) {
    return 'MEETINGS';
  }
  return 'OTHER';
}

export function isReadOnlyWisprTool(tool: Tool): boolean {
  if (tool.annotations?.readOnlyHint === true) return true;
  if (tool.annotations?.destructiveHint === true) return false;
  const lower = tool.name.toLowerCase();
  return !WRITE_OR_MUTATING_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

/**
 * Builds a normalized capability registry directly from live `client.listTools()` output.
 * Never hardcodes unverified tool names or assumes availability.
 */
export function buildToolRegistryFromServerTools(tools: Tool[]): WisprToolDescriptor[] {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema as Record<string, any> | undefined,
    category: categorizeWisprTool(tool.name, tool.description || ''),
    readOnly: isReadOnlyWisprTool(tool),
  }));
}

/**
 * Validates that a tool exists in the user's live discovered registry, is permitted (read-only),
 * and satisfies required schema properties before invoking the remote MCP server.
 */
export function validateToolInvocation(
  registry: WisprToolDescriptor[],
  toolName: string,
  args: Record<string, any> = {}
): { valid: boolean; tool?: WisprToolDescriptor; reason?: string } {
  const tool = registry.find((t) => t.name === toolName);
  if (!tool) {
    return {
      valid: false,
      reason: `Tool "${toolName}" was not discovered on the connected Wispr Flow MCP server (${registry.length} tools registered). Refresh tool discovery or check account permissions.`,
    };
  }

  if (!tool.readOnly) {
    return {
      valid: false,
      reason: `Blocked invocation of non-read-only tool "${toolName}". Omnipanel permits read-only Wispr MCP operations only.`,
    };
  }

  const schema = tool.inputSchema;
  if (schema && Array.isArray(schema.required)) {
    const missing = schema.required.filter(
      (reqKey: string) => args[reqKey] === undefined || args[reqKey] === null || args[reqKey] === ''
    );
    if (missing.length > 0) {
      return {
        valid: false,
        reason: `Missing required argument(s) for "${toolName}": ${missing.join(', ')}`,
      };
    }
  }

  if (schema && schema.properties && typeof schema.properties === 'object') {
    for (const [key, val] of Object.entries(args)) {
      const propDef = schema.properties[key];
      if (!propDef) continue;
      if (propDef.type === 'string' && typeof val !== 'string') {
        return { valid: false, reason: `Argument "${key}" must be a string.` };
      }
      if ((propDef.type === 'number' || propDef.type === 'integer') && typeof val !== 'number') {
        return { valid: false, reason: `Argument "${key}" must be a number.` };
      }
      if (propDef.type === 'boolean' && typeof val !== 'boolean') {
        return { valid: false, reason: `Argument "${key}" must be a boolean.` };
      }
      if (propDef.type === 'array' && !Array.isArray(val)) {
        return { valid: false, reason: `Argument "${key}" must be an array.` };
      }
      if (propDef.type === 'object' && (typeof val !== 'object' || val === null || Array.isArray(val))) {
        return { valid: false, reason: `Argument "${key}" must be an object.` };
      }
    }
  }

  return { valid: true, tool };
}

/**
 * Selects the best available discovered tool matching a preferred candidate list or category.
 */
export function resolveDiscoveredToolName(
  registry: WisprToolDescriptor[],
  preferredNames: string[],
  fallbackCategory?: WisprToolDescriptor['category']
): WisprToolDescriptor | undefined {
  for (const name of preferredNames) {
    const exact = registry.find((t) => t.name === name && t.readOnly);
    if (exact) return exact;
  }
  if (fallbackCategory === 'TRANSCRIPTS') {
    const withTranscriptParam = registry.find(
      (t) => t.readOnly && Boolean(t.inputSchema?.properties?.view_transcript)
    );
    if (withTranscriptParam) return withTranscriptParam;
  }
  if (fallbackCategory) {
    return registry.find((t) => t.category === fallbackCategory && t.readOnly);
  }
  return undefined;
}
