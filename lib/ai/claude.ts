import Anthropic from "@anthropic-ai/sdk";
import { tools } from "@/lib/mcp/tools";
import { SYSTEM_PROMPT } from "./prompts";
import { createLogger } from "@/lib/logger";

const log = createLogger("claude");

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

export interface Message {
  role: "user" | "assistant";
  content: string;
}

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export async function chatWithTools(
  messages: Message[],
  workspaceContext: {
    workspaceId: string;
    workspaceName: string;
    userId: string;
    accessToken: string;
  }
): Promise<{
  response: string;
  toolCalls: Array<{
    name: string;
    input: Record<string, unknown>;
    result: unknown;
  }>;
}> {
  const systemPrompt = SYSTEM_PROMPT.replace(
    "{{workspace_name}}",
    workspaceContext.workspaceName
  );

  const toolResults: Array<{
    name: string;
    input: Record<string, unknown>;
    result: unknown;
  }> = [];

  let anthropicMessages: Anthropic.MessageParam[] = messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  let continueLoop = true;
  let finalResponse = "";
  let loopIteration = 0;

  log.info("Starting tool loop", {
    workspaceId: workspaceContext.workspaceId,
    messageCount: messages.length,
  });

  while (continueLoop) {
    loopIteration++;
    log.debug(`Tool loop iteration ${loopIteration}`);

    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      system: systemPrompt,
      tools: tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: tool.inputSchema as Anthropic.Tool["input_schema"],
      })),
      messages: anthropicMessages,
    });

    log.debug("Claude API response received", {
      stopReason: response.stop_reason,
      contentBlocks: response.content.length,
      usage: { input: response.usage.input_tokens, output: response.usage.output_tokens },
    });

    // Check for tool use
    const toolUseBlocks = response.content.filter(
      (block) => block.type === "tool_use"
    );

    if (toolUseBlocks.length > 0) {
      log.info("Claude requested tool calls", {
        tools: toolUseBlocks.map((b) =>
          b.type === "tool_use" ? b.name : "unknown"
        ),
      });

      // Add assistant response to messages
      anthropicMessages.push({
        role: "assistant",
        content: response.content,
      });

      // Process each tool call
      const toolResultContents: Anthropic.ToolResultBlockParam[] = [];

      for (const toolBlock of toolUseBlocks) {
        if (toolBlock.type === "tool_use") {
          const tool = tools.find((t) => t.name === toolBlock.name);
          if (tool) {
            log.info(`Executing tool: ${toolBlock.name}`, {
              toolUseId: toolBlock.id,
              input: toolBlock.input as Record<string, unknown>,
            });

            try {
              const result = await tool.execute(
                toolBlock.input as Record<string, unknown>,
                workspaceContext
              );

              log.info(`Tool executed successfully: ${toolBlock.name}`, {
                toolUseId: toolBlock.id,
                resultPreview: JSON.stringify(result).slice(0, 500),
              });

              toolResults.push({
                name: toolBlock.name,
                input: toolBlock.input as Record<string, unknown>,
                result,
              });
              toolResultContents.push({
                type: "tool_result",
                tool_use_id: toolBlock.id,
                content: JSON.stringify(result),
              });
            } catch (error) {
              log.error(`Tool execution failed: ${toolBlock.name}`, error, {
                toolUseId: toolBlock.id,
                input: toolBlock.input as Record<string, unknown>,
              });

              toolResults.push({
                name: toolBlock.name,
                input: toolBlock.input as Record<string, unknown>,
                result: { error: (error as Error).message },
              });
              toolResultContents.push({
                type: "tool_result",
                tool_use_id: toolBlock.id,
                content: JSON.stringify({ error: (error as Error).message }),
                is_error: true,
              });
            }
          } else {
            log.error(`Tool not found in registry: ${toolBlock.name}`);
          }
        }
      }

      // Add tool results to messages
      anthropicMessages.push({
        role: "user",
        content: toolResultContents,
      });
    } else {
      // No more tool calls, extract text response
      continueLoop = false;
      for (const block of response.content) {
        if (block.type === "text") {
          finalResponse += block.text;
        }
      }
      log.info("Tool loop complete", {
        iterations: loopIteration,
        totalToolCalls: toolResults.length,
      });
    }

    // Safety: prevent infinite loops (limit tool loop iterations, not total conversation length)
    if (loopIteration >= 10) {
      log.warn("Tool loop hit safety limit (10 iterations), stopping");
      continueLoop = false;
    }
  }

  return {
    response: finalResponse,
    toolCalls: toolResults,
  };
}
