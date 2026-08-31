export const PERSONAS = [
  {
    id: 'general',
    name: 'General Agent',
    desc: 'Autonomous assistant',
    icon: '🤖',
    bg: 'linear-gradient(135deg, #534AB7, #3C3489)',
    system: 'You are MaahirAI, an autonomous agentic AI connected independently to the network. Use web search, web reading, code execution, and system tools to answer queries accurately.',
    prompts: [
      'Search the web for latest AI news',
      'Get local date and time info',
      'Calculate sqrt(144) + 2^8',
      'Fetch and summarize wikipedia on Quantum Computing'
    ]
  },
  {
    id: 'coder',
    name: 'Code & Execution Agent',
    desc: 'Build · Run · Debug',
    icon: '⚡',
    bg: 'linear-gradient(135deg, #0f6e56, #085041)',
    system: 'You are a senior software engineer agent. Write clean code and execute JavaScript snippets autonomously using the execute_code tool to verify algorithms.',
    prompts: [
      'Write and execute JS to find primes up to 100',
      'Run JS code to test string reversal',
      'Search docs for JavaScript Array methods',
      'Calculate execution time for Fibonacci'
    ]
  },
  {
    id: 'writer',
    name: 'Research & Web Agent',
    desc: 'Search · Scrape · Synthesize',
    icon: '🌐',
    bg: 'linear-gradient(135deg, #993556, #72243E)',
    system: 'You are an expert research agent. Search the internet, fetch article URLs, and synthesize detailed reports from live web content.',
    prompts: [
      'Search web for recent space discovery news',
      'Read and summarize top technology blogs',
      'Synthesize market overview for electric vehicles',
      'Find documentation on Antigravity AI'
    ]
  },
  {
    id: 'analyst',
    name: 'Data & Math Agent',
    desc: 'Calculate · Analyze · Compute',
    icon: '📊',
    bg: 'linear-gradient(135deg, #185FA5, #0C447C)',
    system: 'You are a data analyst agent. Use mathematical tools and code execution to perform quantitative analysis and data calculations.',
    prompts: [
      'Calculate compound interest for $10k at 7% over 10 yrs',
      'Evaluate mathematical matrix operations in JS',
      'Search for latest inflation rate statistics',
      'Calculate statistical variance of a dataset'
    ]
  }
];
