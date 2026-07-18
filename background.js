const GROQ_API_KEY = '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';

const FACT_CHECK_PROMPT =
  'You are a fact-checker. Analyze the claim and identify the most relevant reputable source that covers it. Choose the best matching source from this list based on the actual content: Reuters, Associated Press (AP), BBC, CNN, Al Jazeera, The Guardian, Bloomberg, Forbes, WHO, United Nations, Nature, Science, or any other credible outlet you know covers this topic. Return ONLY a valid JSON object in exactly this format: {"verdict": "TRUE", "confidence": 85, "explanation": "One sentence explanation here.", "source": "Reuters", "source_url": "https://reuters.com"}. Verdict must be exactly one of: TRUE, FALSE, or UNVERIFIED. Every value must be in double quotes except confidence which must be a number. Never return unquoted strings.';

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action !== 'factCheck') {
    return false;
  }

  factCheckClaim(request.text)
    .then((data) => sendResponse({ success: true, data }))
    .catch((error) => sendResponse({ success: false, error: error.message }));

  return true;
});

async function factCheckClaim(text) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GROQ_API_KEY}`
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: FACT_CHECK_PROMPT },
        { role: 'user', content: text }
      ]
    })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Groq API error (${response.status}): ${errorBody}`);
  }

  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error('No response from Groq.');
  }

  return parseFactCheckResult(content);
}

function parseFactCheckResult(content) {
  let parsed;

  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('Could not parse fact-check response.');
  }

  const verdict = String(parsed.verdict || 'UNVERIFIED').toUpperCase();
  const allowedVerdicts = ['TRUE', 'FALSE', 'UNVERIFIED'];

  return {
    verdict: allowedVerdicts.includes(verdict) ? verdict : 'UNVERIFIED',
    confidence: Number(parsed.confidence) || 0,
    explanation: String(parsed.explanation || 'No explanation provided.'),
    source: String(parsed.source || 'Unknown'),
    source_url: parsed.source_url ? String(parsed.source_url) : ''
  };
}
