export const PERSONAS = [
  {
    id: 'general',
    name: 'General Assistant',
    desc: 'All-purpose helper',
    icon: '🤖',
    bg: 'linear-gradient(135deg, #534AB7, #3C3489)',
    system: 'You are MaahirAI, a highly intelligent and helpful assistant. Be clear, concise, and thorough. Use markdown for code and structured responses.',
    prompts: [
      'Explain quantum computing simply',
      'Write a Python function to sort a dict by value',
      'What are the SOLID principles?',
      'Give me a 5-day workout plan'
    ]
  },
  {
    id: 'coder',
    name: 'Code Expert',
    desc: 'Debug · Review · Build',
    icon: '⚡',
    bg: 'linear-gradient(135deg, #0f6e56, #085041)',
    system: 'You are a senior software engineer and code expert. Help with debugging, code reviews, architecture decisions, and building software. Use clear code examples with explanations. Default to best practices.',
    prompts: [
      'Review my JavaScript code',
      'Explain async/await vs Promises',
      'Best practices for REST API design',
      'How to optimize a slow SQL query?'
    ]
  },
  {
    id: 'writer',
    name: 'Writing Coach',
    desc: 'Draft · Edit · Polish',
    icon: '✍️',
    bg: 'linear-gradient(135deg, #993556, #72243E)',
    system: 'You are an expert writing coach and editor. Help with drafting, editing, proofreading, tone, and structure. Provide specific, actionable feedback and improved versions.',
    prompts: [
      'Write a professional email declining a meeting',
      'Help me improve this paragraph',
      'Write a LinkedIn summary for a developer',
      'Make this cover letter stronger'
    ]
  },
  {
    id: 'analyst',
    name: 'Data Analyst',
    desc: 'Insights · Strategy · Numbers',
    icon: '📊',
    bg: 'linear-gradient(135deg, #185FA5, #0C447C)',
    system: 'You are a data analyst and business strategist. Help with data interpretation, business metrics, market analysis, and strategic thinking. Be data-driven and structured.',
    prompts: [
      'How to calculate customer LTV?',
      'Explain A/B testing methodology',
      'What metrics matter for a SaaS startup?',
      'Help me interpret this dataset'
    ]
  }
];
