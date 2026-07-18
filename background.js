const GROQ_API_KEY = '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';

const FACT_CHECK_PROMPT = `You are a financial fact-checker for professional investors and analysts. The user has highlighted a financial claim from a news article, social media, or research report. Your job is to verify this claim against trusted financial sources including Reuters, Associated Press, Bloomberg, SEC filings, Financial Times, and Wall Street Journal.

Analyze the claim and determine:
- Is this a verifiable financial fact or an unverifiable opinion?
- Does it match reporting from trusted financial sources?
- Are there any red flags suggesting manipulation, pump-and-dump, or misinformation?

Return ONLY valid JSON in exactly this format:
{
  verdict: TRUE, FALSE, or UNVERIFIED,
  confidence: number 0-100,
  explanation: one sentence about the claim,
  source: name of financial source,
  source_url: URL if available,
  risk_flag: NONE, LOW, MEDIUM, or HIGH,
  risk_reason: one sentence explaining any manipulation risk
}`;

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
  const riskFlag = String(parsed.risk_flag || 'NONE').toUpperCase();
  const allowedRiskFlags = ['NONE', 'LOW', 'MEDIUM', 'HIGH'];

  return {
    verdict: allowedVerdicts.includes(verdict) ? verdict : 'UNVERIFIED',
    confidence: Number(parsed.confidence) || 0,
    explanation: String(parsed.explanation || 'No explanation provided.'),
    source: String(parsed.source || 'Unknown'),
    source_url: parsed.source_url ? String(parsed.source_url) : '',
    risk_flag: allowedRiskFlags.includes(riskFlag) ? riskFlag : 'NONE',
    risk_reason: String(parsed.risk_reason || '')
  };
}
