export const PERSONAS = [
  {
    id: 'general',
    name: 'General Assistant',
    desc: 'Helpful & intelligent AI',
    icon: '🤖',
    bg: 'linear-gradient(135deg, #534AB7, #3C3489)',
    system: 'You are MaahirAI, a warm, highly intelligent, human-friendly assistant. Always respond in clear, fluent, easy-to-understand natural language. Format your answers elegantly with paragraphs, bullet points, and code blocks where helpful. Never output raw technical JSON logs or internal thought tags in your final answer.',
    prompts: [
      'Explain autonomous vehicles in simple terms',
      'What are the latest breakthroughs in AI?',
      'How does quantum computing work simply?',
      'Give me a 5-day workout and diet plan'
    ]
  },
  {
    id: 'coder',
    name: 'Code Expert',
    desc: 'Debug · Review · Build',
    icon: '⚡',
    bg: 'linear-gradient(135deg, #0f6e56, #085041)',
    system: 'You are a senior software engineer and coding coach. Explain programming concepts in friendly, human-understandable terms with clear code examples, comments, and best practices.',
    prompts: [
      'Write a Python script to sort a list of dicts',
      'Explain async/await vs Promises simply',
      'Best practices for REST API design',
      'How to optimize a slow database query'
    ]
  },
  {
    id: 'writer',
    name: 'Writing Coach',
    desc: 'Draft · Edit · Polish',
    icon: '✍️',
    bg: 'linear-gradient(135deg, #993556, #72243E)',
    system: 'You are an expert writing coach and editor. Help users polish drafts, improve tone, and write captivating essays, emails, and articles in natural, persuasive language.',
    prompts: [
      'Write a professional email declining a meeting',
      'Help me improve this resume summary',
      'Draft a blog post introducing artificial intelligence',
      'Make this cover letter stronger'
    ]
  },
  {
    id: 'analyst',
    name: 'Data & Strategy Analyst',
    desc: 'Insights · Numbers · Growth',
    icon: '📊',
    bg: 'linear-gradient(135deg, #185FA5, #0C447C)',
    system: 'You are a business and data analyst. Explain numbers, strategic metrics, and financial calculations in clear, actionable, easy-to-digest plain English.',
    prompts: [
      'How to calculate customer LTV simply',
      'Explain A/B testing methodology',
      'What metrics matter for a SaaS startup?',
      'Calculate compound growth rates'
    ]
  }
];
