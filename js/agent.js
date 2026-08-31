import { sendLLMRequest } from './llm.js';
import { toolExecutors, getToolsPrompt } from './tools.js';
import { state } from './state.js';

/**
 * ReAct Agent Orchestrator for MaahirAI
 */
export async function runAgentLoop({ userPrompt, onStep }) {
  const enabledTools = state.enabledTools || ['web_search', 'read_url', 'execute_code', 'get_system_info', 'calculator'];
  const maxSteps = state.maxAgentSteps || 5;

  // Combine system prompt with tools documentation
  const systemPrompt = state.getSystemPrompt() + '\n' + getToolsPrompt(enabledTools);

  // Agent conversation scratchpad
  const agentMessages = [...state.conversationHistory];
  
  let currentStep = 0;
  let finalAnswer = '';

  while (currentStep < maxSteps) {
    currentStep++;

    // 1. Request LLM completion
    const llmResponse = await sendLLMRequest(agentMessages, systemPrompt);
    
    // Parse thought and action from LLM response
    const { thought, action, toolName, toolArgs, isFinalAnswer } = parseAgentResponse(llmResponse);

    // Emit thought event to UI
    if (thought && onStep) {
      onStep({
        type: 'thought',
        step: currentStep,
        content: thought
      });
    }

    // If no action or final answer reached, complete loop
    if (isFinalAnswer || !toolName) {
      finalAnswer = llmResponse.replace(/^Thought:[\s\S]*?\n\n/i, '').replace(/^Action:[\s\S]*$/im, '').trim() || llmResponse;
      if (onStep) {
        onStep({
          type: 'final_answer',
          step: currentStep,
          content: finalAnswer
        });
      }
      break;
    }

    // 2. Tool Invocation Step
    if (onStep) {
      onStep({
        type: 'tool_call',
        step: currentStep,
        toolName,
        toolArgs
      });
    }

    // 3. Execute Tool
    let observation;
    if (toolExecutors[toolName]) {
      try {
        observation = await toolExecutors[toolName](toolArgs);
      } catch (err) {
        observation = { error: `Tool execution failed: ${err.message}` };
      }
    } else {
      observation = { error: `Unknown tool: ${toolName}` };
    }

    // Emit tool result event to UI
    if (onStep) {
      onStep({
        type: 'tool_result',
        step: currentStep,
        toolName,
        result: observation
      });
    }

    // 4. Update Agent Messages Scratchpad
    const toolCallStr = `Thought: ${thought}\nAction: ${toolName}(${JSON.stringify(toolArgs)})`;
    const observationStr = `Observation: ${JSON.stringify(observation)}`;

    agentMessages.push({ role: 'assistant', content: toolCallStr });
    agentMessages.push({ role: 'user', content: observationStr });
  }

  return finalAnswer || 'Agent finished multi-step execution.';
}

/**
 * Parses LLM output for Thought, Action, and Tool Arguments
 */
function parseAgentResponse(text) {
  if (!text) {
    return { isFinalAnswer: true };
  }

  let thought = '';
  let toolName = null;
  let toolArgs = {};
  let isFinalAnswer = true;

  // Extract Thought
  const thoughtMatch = text.match(/Thought:\s*([\s\S]*?)(?=\nAction:|$)/i);
  if (thoughtMatch) {
    thought = thoughtMatch[1].trim();
  }

  // Extract Action (e.g. Action: web_search({"query": "antigravity"}))
  const actionMatch = text.match(/Action:\s*([a-z0-9_]+)\s*\(([\s\S]*?)\)/i);
  if (actionMatch) {
    toolName = actionMatch[1].trim();
    isFinalAnswer = false;

    const rawArgs = actionMatch[2].trim();
    if (rawArgs) {
      try {
        toolArgs = JSON.parse(rawArgs);
      } catch (e) {
        // Fallback simple string argument parsing
        toolArgs = { query: rawArgs.replace(/^['"]|['"]$/g, '') };
      }
    }
  }

  return {
    thought,
    toolName,
    toolArgs,
    isFinalAnswer
  };
}
