import { db } from '../db.js';

function getEffectiveConfig() {
  const dbConfig = db.getAiConfig();
  const provider = (process.env.AI_PROVIDER || dbConfig.provider || 'gemini').toLowerCase();
  const model = process.env.AI_MODEL || dbConfig.model || '';
  const apiKey = process.env.AI_API_KEY || db.state.aiConfig?.apiKey || '';
  const baseUrl = process.env.AI_BASE_URL || dbConfig.baseUrl || '';

  return { provider, model, apiKey, baseUrl };
}

export async function modelStatus() {
  const { provider, model, apiKey, baseUrl } = getEffectiveConfig();

  if (!model) {
    return {
      available: false,
      configured: false,
      provider,
      model: '',
      reason: 'AI model has not been configured yet. Provide your preferred model name and credentials in .env or Assistant Settings.'
    };
  }

  if (provider === 'gemini' && !apiKey) {
    return {
      available: false,
      configured: false,
      provider: 'gemini',
      model,
      reason: 'Gemini API key is required. Set AI_API_KEY in .env or in Assistant Settings.'
    };
  }

  if (provider === 'openai' && !apiKey) {
    return {
      available: false,
      configured: false,
      provider: 'openai',
      model,
      reason: 'OpenAI API key is required. Set AI_API_KEY in .env or in Assistant Settings.'
    };
  }

  if (provider === 'anthropic' && !apiKey) {
    return {
      available: false,
      configured: false,
      provider: 'anthropic',
      model,
      reason: 'Anthropic API key is required. Set AI_API_KEY in .env or in Assistant Settings.'
    };
  }

  if (provider === 'ollama') {
    const url = baseUrl || 'http://127.0.0.1:11434';
    try {
      const resp = await fetch(`${url.replace(/\/$/, '')}/api/tags`, { signal: AbortSignal.timeout(3000) });
      if (!resp.ok) return { available: false, configured: true, provider, model, reason: 'Ollama is running but returned an error.' };
      const data = await resp.json();
      const installed = (data.models || []).some(m => m.name === model || m.name?.startsWith(`${model}:`));
      return {
        available: installed,
        configured: true,
        provider,
        model,
        reason: installed ? undefined : `Model '${model}' is not installed in local Ollama. Run 'ollama pull ${model}' or select an installed model.`
      };
    } catch {
      return {
        available: false,
        configured: true,
        provider,
        model,
        reason: 'Ollama server cannot be reached at ' + url
      };
    }
  }

  // Cloud providers with keys are ready
  return {
    available: true,
    configured: true,
    provider,
    model
  };
}

export async function generateAnswer({ message, history = [], passages = [] }) {
  const status = await modelStatus();
  const { provider, model, apiKey, baseUrl } = getEffectiveConfig();

  if (!status.available) {
    const err = new Error(status.reason || 'AI model is not ready.');
    err.code = status.configured ? 'MODEL_UNAVAILABLE' : 'MODEL_NOT_CONFIGURED';
    throw err;
  }

  const context = passages.length
    ? passages.map(item => `[${item.title}]\n${item.text}`).join('\n\n')
    : 'No specific approved documentation excerpt was matched for this query.';

  const systemPrompt = `You are the Intelligent Student 360 AI Assistant.
You assist students, tutors, faculty, and administrators with academic questions, course tracking, mentoring guidance, student support cases, and campus operations.
Be concise, helpful, and professional.
Use the following approved institutional knowledge when applicable:
${context}
Cite sources in square brackets like [Title] when referencing them. If something is unknown or not recorded, inform the user clearly.`;

  if (provider === 'gemini') {
    return callGemini({ model, apiKey, systemPrompt, message, history });
  } else if (provider === 'openai' || provider === 'custom') {
    return callOpenAI({ model, apiKey, baseUrl, systemPrompt, message, history });
  } else if (provider === 'anthropic') {
    return callAnthropic({ model, apiKey, systemPrompt, message, history });
  } else if (provider === 'ollama') {
    return callOllama({ model, baseUrl, systemPrompt, message, history });
  } else {
    throw new Error(`Unsupported AI provider: ${provider}`);
  }
}

async function callGemini({ model, apiKey, systemPrompt, message, history }) {
  const modelClean = model.replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelClean}:generateContent?key=${apiKey}`;

  const contents = [
    { role: 'user', parts: [{ text: systemPrompt + '\n\nPlease acknowledge and follow these instructions.' }] },
    { role: 'model', parts: [{ text: 'Understood. I am the Intelligent Student 360 Assistant ready to help.' }] },
    ...history.slice(-8).map(h => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.content }]
    })),
    { role: 'user', parts: [{ text: message }] }
  ];

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ contents }),
    signal: AbortSignal.timeout(60000)
  });

  if (!response.ok) {
    const errData = await response.text();
    throw new Error(`Gemini API returned error (${response.status}): ${errData}`);
  }

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) throw new Error('Empty response from Gemini.');
  return text;
}

async function callOpenAI({ model, apiKey, baseUrl, systemPrompt, message, history }) {
  const base = (baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  const url = `${base}/chat/completions`;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-8).map(h => ({ role: h.role, content: h.content })),
    { role: 'user', content: message }
  ];

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({ model, messages, temperature: 0.3 }),
    signal: AbortSignal.timeout(60000)
  });

  if (!response.ok) {
    const errData = await response.text();
    throw new Error(`OpenAI API returned error (${response.status}): ${errData}`);
  }

  const data = await response.json();
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('Empty response from OpenAI.');
  return text;
}

async function callAnthropic({ model, apiKey, systemPrompt, message, history }) {
  const url = 'https://api.anthropic.com/v1/messages';

  const messages = [
    ...history.slice(-8).map(h => ({ role: h.role, content: h.content })),
    { role: 'user', content: message }
  ];

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      system: systemPrompt,
      max_tokens: 2048,
      messages
    }),
    signal: AbortSignal.timeout(60000)
  });

  if (!response.ok) {
    const errData = await response.text();
    throw new Error(`Claude API returned error (${response.status}): ${errData}`);
  }

  const data = await response.json();
  const text = data.content?.[0]?.text?.trim();
  if (!text) throw new Error('Empty response from Claude.');
  return text;
}

async function callOllama({ model, baseUrl, systemPrompt, message, history }) {
  const url = (baseUrl || 'http://127.0.0.1:11434').replace(/\/$/, '') + '/api/chat';

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-8).map(h => ({ role: h.role, content: h.content })),
    { role: 'user', content: message }
  ];

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages, stream: false }),
    signal: AbortSignal.timeout(60000)
  });

  if (!response.ok) {
    throw new Error(`Ollama returned status ${response.status}`);
  }

  const data = await response.json();
  const text = data.message?.content?.trim();
  if (!text) throw new Error('Empty response from Ollama.');
  return text;
}
