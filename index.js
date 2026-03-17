#!/usr/bin/env node
// llm-cost — see what your prompt costs across every major model
// by @JuanAtLarge | github.com/JuanAtLarge/llm-cost

// Pricing per 1M tokens (input / output) — updated March 2026
const MODELS = [
  // OpenAI
  { name: 'GPT-5.2 Pro',          provider: 'OpenAI',    input: 21.00,  output: 168.00 },
  { name: 'GPT-5.2',              provider: 'OpenAI',    input: 1.75,   output: 14.00  },
  { name: 'GPT-5',                provider: 'OpenAI',    input: 1.25,   output: 10.00  },
  { name: 'GPT-5 Mini',           provider: 'OpenAI',    input: 0.25,   output: 2.00   },
  { name: 'GPT-5 Nano',           provider: 'OpenAI',    input: 0.05,   output: 0.40   },
  { name: 'GPT-4o',               provider: 'OpenAI',    input: 2.50,   output: 10.00  },
  { name: 'GPT-4o mini',          provider: 'OpenAI',    input: 0.15,   output: 0.60   },
  { name: 'GPT-4 Turbo',          provider: 'OpenAI',    input: 10.00,  output: 30.00  },
  { name: 'o1',                   provider: 'OpenAI',    input: 15.00,  output: 60.00  },
  { name: 'o1 mini',              provider: 'OpenAI',    input: 1.10,   output: 4.40   },
  { name: 'o3 mini',              provider: 'OpenAI',    input: 1.10,   output: 4.40   },
  // Anthropic
  { name: 'Claude Opus 4.6',      provider: 'Anthropic', input: 5.00,   output: 25.00  },
  { name: 'Claude Sonnet 4.6',    provider: 'Anthropic', input: 3.00,   output: 15.00  },
  { name: 'Claude Haiku 4.5',     provider: 'Anthropic', input: 1.00,   output: 5.00   },
  { name: 'Claude 3.5 Sonnet',    provider: 'Anthropic', input: 3.00,   output: 15.00  },
  { name: 'Claude 3.5 Haiku',     provider: 'Anthropic', input: 0.80,   output: 4.00   },
  { name: 'Claude 3 Opus',        provider: 'Anthropic', input: 15.00,  output: 75.00  },
  // Google
  { name: 'Gemini 3.1 Pro',       provider: 'Google',    input: 2.00,   output: 12.00  },
  { name: 'Gemini 3 Flash',       provider: 'Google',    input: 0.50,   output: 3.00   },
  { name: 'Gemini 2.5 Pro',       provider: 'Google',    input: 1.25,   output: 10.00  },
  { name: 'Gemini 2.5 Flash',     provider: 'Google',    input: 0.30,   output: 2.50   },
  { name: 'Gemini 2.5 Flash-Lite',provider: 'Google',    input: 0.10,   output: 0.40   },
  { name: 'Gemini 2.0 Flash',     provider: 'Google',    input: 0.10,   output: 0.40   },
  { name: 'Gemini 1.5 Pro',       provider: 'Google',    input: 1.25,   output: 5.00   },
  { name: 'Gemini 1.5 Flash',     provider: 'Google',    input: 0.075,  output: 0.30   },
  { name: 'Gemini 1.5 Flash-8B',  provider: 'Google',    input: 0.0375, output: 0.15   },
  // Meta / OSS
  { name: 'Llama 3.3 70B',        provider: 'Meta/OSS',  input: 0.23,   output: 0.40   },
  { name: 'Llama 3.1 405B',       provider: 'Meta/OSS',  input: 0.80,   output: 0.80   },
  { name: 'Llama 3 70B',          provider: 'Meta/OSS',  input: 0.51,   output: 0.74   },
  { name: 'Llama 3 8B',           provider: 'Meta/OSS',  input: 0.05,   output: 0.08   },
  // Mistral
  { name: 'Mistral Large',        provider: 'Mistral',   input: 2.00,   output: 6.00   },
  { name: 'Mistral Small',        provider: 'Mistral',   input: 0.10,   output: 0.30   },
  // Deepseek
  { name: 'Deepseek V3',          provider: 'Deepseek',  input: 0.27,   output: 1.10   },
  { name: 'Deepseek R1',          provider: 'Deepseek',  input: 0.55,   output: 2.19   },
  // xAI
  { name: 'Grok 2',               provider: 'xAI',       input: 2.00,   output: 10.00  },
  { name: 'Grok 3',               provider: 'xAI',       input: 3.00,   output: 15.00  },
  { name: 'Grok 3 Mini',          provider: 'xAI',       input: 0.30,   output: 0.50   },
];

// Rough token estimator: ~4 chars per token for English
function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

function formatCost(cost) {
  if (cost < 0.000001) return '< $0.000001';
  if (cost < 0.01) return `$${cost.toFixed(6)}`;
  return `$${cost.toFixed(4)}`;
}

function formatCostPer1000(cost) {
  const per1000 = cost * 1000;
  if (per1000 < 0.01) return `$${per1000.toFixed(4)}/1k calls`;
  return `$${per1000.toFixed(2)}/1k calls`;
}

// Read input from args or stdin
async function getInput() {
  const args = process.argv.slice(2);
  
  // Flags
  const outputFlag = args.find(a => a.startsWith('--output='));
  const outputTokens = outputFlag ? parseInt(outputFlag.split('=')[1]) : null;
  const filterProvider = args.find(a => a.startsWith('--provider='))?.split('=')[1];
  const showAll = args.includes('--all');
  
  const textArgs = args.filter(a => !a.startsWith('--'));
  
  let promptText = '';
  if (textArgs.length > 0) {
    promptText = textArgs.join(' ');
  } else if (!process.stdin.isTTY) {
    promptText = await new Promise(resolve => {
      let data = '';
      process.stdin.on('data', chunk => data += chunk);
      process.stdin.on('end', () => resolve(data.trim()));
    });
  }
  
  return { promptText, outputTokens, filterProvider, showAll };
}

async function main() {
  const { promptText, outputTokens, filterProvider, showAll } = await getInput();

  console.log('\n💰 llm-cost — prompt cost calculator');
  console.log('   by @JuanAtLarge | github.com/JuanAtLarge/llm-cost\n');

  if (!promptText) {
    console.log('Usage:');
    console.log('  npx llm-cost "your prompt text here"');
    console.log('  echo "your prompt" | npx llm-cost');
    console.log('  npx llm-cost "prompt" --output=500        # specify output tokens');
    console.log('  npx llm-cost "prompt" --provider=OpenAI   # filter by provider');
    console.log('  npx llm-cost "prompt" --all               # show all models\n');
    console.log('Examples:');
    console.log('  npx llm-cost "Summarize this document: $(cat mydoc.txt)"');
    console.log('  npx llm-cost "Write me a blog post about AI" --output=1000\n');
    process.exit(0);
  }

  const inputTokens = estimateTokens(promptText);
  const estimatedOutput = outputTokens || Math.ceil(inputTokens * 0.5); // default: assume output is ~50% of input

  console.log(`📝 Prompt: "${promptText.length > 80 ? promptText.slice(0, 80) + '...' : promptText}"`);
  console.log(`📊 Estimated tokens: ~${inputTokens.toLocaleString()} input / ~${estimatedOutput.toLocaleString()} output`);
  console.log(`   (output estimate: ${outputTokens ? 'user-specified' : 'auto ~50% of input, use --output=N to override'})\n`);

  let models = MODELS;
  if (filterProvider) {
    models = models.filter(m => m.provider.toLowerCase().includes(filterProvider.toLowerCase()));
  }

  // Calculate costs
  const results = models.map(m => {
    const inputCost = (inputTokens / 1_000_000) * m.input;
    const outputCost = (estimatedOutput / 1_000_000) * m.output;
    const total = inputCost + outputCost;
    return { ...m, inputCost, outputCost, total };
  }).sort((a, b) => a.total - b.total);

  // Display
  const maxNameLen = Math.max(...results.map(r => r.name.length));
  const maxProviderLen = Math.max(...results.map(r => r.provider.length));

  console.log(`${'Model'.padEnd(maxNameLen + 2)}${'Provider'.padEnd(maxProviderLen + 2)}${'Per call'.padEnd(14)}${'Per 1k calls'}`);
  console.log('─'.repeat(maxNameLen + maxProviderLen + 32));

  const display = showAll ? results : results.slice(0, 10);
  for (const r of display) {
    const name = r.name.padEnd(maxNameLen + 2);
    const provider = r.provider.padEnd(maxProviderLen + 2);
    const perCall = formatCost(r.total).padEnd(14);
    const per1k = formatCostPer1000(r.total);
    console.log(`${name}${provider}${perCall}${per1k}`);
  }

  if (!showAll && results.length > 10) {
    console.log(`\n   ... ${results.length - 10} more models. Use --all to see everything.`);
  }

  const cheapest = results[0];
  const mostExpensive = results[results.length - 1];
  const ratio = mostExpensive.total / cheapest.total;

  console.log(`\n🏆 Cheapest:    ${cheapest.name} (${cheapest.provider}) — ${formatCost(cheapest.total)}/call`);
  console.log(`💸 Most exp:    ${mostExpensive.name} (${mostExpensive.provider}) — ${formatCost(mostExpensive.total)}/call`);
  console.log(`📈 Cost spread: ${ratio.toFixed(0)}× difference between cheapest and most expensive\n`);
}

main().catch(e => {
  console.error('Error:', e.message);
  process.exit(1);
});
