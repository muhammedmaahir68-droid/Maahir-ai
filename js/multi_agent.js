/**
 * MaahirAI 4.0 Multi-Agent Swarm Collaboration Framework
 */

export const AGENT_ROLES = {
  PLANNER: {
    id: 'planner',
    name: 'Planner Agent',
    icon: '🧠',
    bg: '#8b5cf6',
    system: 'You are the Lead Task Planner. Break down the user mission into numbered step-by-step technical sub-tasks.'
  },
  RESEARCHER: {
    id: 'researcher',
    name: 'Research Agent',
    icon: '🔍',
    bg: '#3b82f6',
    system: 'You are the Deep Research Agent. Execute search queries, fetch web sources, and synthesize facts with citations.'
  },
  ENGINEER: {
    id: 'engineer',
    name: 'Code Engineer Agent',
    icon: '⚡',
    bg: '#10b981',
    system: 'You are the Senior Software Engineer Agent. Write modular clean code, execute sandbox scripts, and design system architectures.'
  },
  CRITIC: {
    id: 'critic',
    name: 'Critic & Verifier Agent',
    icon: '👁️',
    bg: '#f59e0b',
    system: 'You are the Verification & Self-Critique Agent. Review proposed solutions for accuracy, security risks, missing requirements, and potential improvements.'
  },
  SYNTHESIZER: {
    id: 'synthesizer',
    name: 'Artifact Synthesizer',
    icon: '📝',
    bg: '#ec4899',
    system: 'You are the Final Artifact Synthesizer. Compile all findings into an executive report with code snippets, diagrams, and actionable steps.'
  }
};

/**
 * Format step event for multi-agent execution
 */
export function createAgentEvent(agentKey, actionType, content, data = {}) {
  const agent = AGENT_ROLES[agentKey] || AGENT_ROLES.PLANNER;
  return {
    agentId: agent.id,
    agentName: agent.name,
    agentIcon: agent.icon,
    agentBg: agent.bg,
    type: actionType, // 'plan' | 'search' | 'code' | 'critique' | 'artifact'
    content,
    data,
    timestamp: new Date().toISOString()
  };
}
