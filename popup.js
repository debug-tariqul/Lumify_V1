const checkBtn = document.getElementById('checkBtn');
const statusEl = document.getElementById('status');
const verdictCard = document.getElementById('verdictCard');
const verdictBadge = document.getElementById('verdictBadge');
const confidenceEl = document.getElementById('confidence');
const explanationEl = document.getElementById('explanation');
const sourceLinkEl = document.getElementById('sourceLink');
const riskFlagEl = document.getElementById('riskFlag');
const highlightedTextEl = document.getElementById('highlightedText');

function setStatus(message, type = '') {
  statusEl.textContent = message;
  statusEl.className = `status${type ? ` ${type}` : ''}`;
}

function hideVerdict() {
  verdictCard.classList.remove('visible');
  riskFlagEl.classList.remove('visible', 'low', 'medium', 'high');
  riskFlagEl.textContent = '';
}

function getSourceUrl(result, claimText) {
  const sourceUrl = (result.source_url || '').trim();

  if (sourceUrl && /^https?:\/\//i.test(sourceUrl)) {
    return sourceUrl;
  }

  const sourceName = result.source || 'Unknown';
  const query = claimText ? `${sourceName} ${claimText}` : sourceName;

  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

function showRiskFlag(result) {
  const riskFlag = (result.risk_flag || 'NONE').toUpperCase();

  riskFlagEl.classList.remove('visible', 'low', 'medium', 'high');
  riskFlagEl.textContent = '';

  if (riskFlag === 'NONE') {
    return;
  }

  const messages = {
    LOW: 'Low manipulation risk',
    MEDIUM: 'Verify independently',
    HIGH: 'High manipulation risk — do not act on this claim'
  };

  const message = messages[riskFlag];
  if (!message) {
    return;
  }

  riskFlagEl.textContent = message;
  riskFlagEl.classList.add('visible', riskFlag.toLowerCase());
}

function showVerdict(result, selectedText) {
  const verdict = (result.verdict || 'UNVERIFIED').toUpperCase();
  const verdictClass = verdict.toLowerCase();

  verdictBadge.textContent = verdict;
  verdictBadge.className = `verdict-badge ${verdictClass}`;

  const confidence = Math.min(100, Math.max(0, Number(result.confidence) || 0));
  confidenceEl.textContent = `${confidence}% confidence`;

  explanationEl.textContent = result.explanation || 'No explanation provided.';

  const sourceName = result.source || 'Unknown';
  const sourceUrl = getSourceUrl(result, selectedText);

  sourceLinkEl.textContent = sourceName;
  sourceLinkEl.href = sourceUrl;
  sourceLinkEl.onclick = (event) => {
    event.preventDefault();
    chrome.tabs.create({ url: sourceUrl });
  };

  showRiskFlag(result);

  if (selectedText) {
    highlightedTextEl.hidden = false;
    highlightedTextEl.innerHTML = `Checked: <em>"${escapeHtml(selectedText)}"</em>`;
  } else {
    highlightedTextEl.hidden = true;
  }

  verdictCard.classList.add('visible');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

async function getSelectedText() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.id) {
    throw new Error('No active tab found.');
  }

  if (tab.url?.startsWith('chrome://') || tab.url?.startsWith('chrome-extension://')) {
    throw new Error('Cannot read text on this page. Try a regular website.');
  }

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => window.getSelection().toString().trim()
  });

  return result || '';
}

checkBtn.addEventListener('click', async () => {
  hideVerdict();
  checkBtn.disabled = true;
  setStatus('Checking sources...', 'loading');

  try {
    const selectedText = await getSelectedText();

    if (!selectedText) {
      setStatus('No text highlighted. Select text on the page first.', 'error');
      return;
    }

    const response = await chrome.runtime.sendMessage({
      action: 'factCheck',
      text: selectedText
    });

    if (!response?.success) {
      throw new Error(response?.error || 'Fact-check failed.');
    }

    setStatus('');
    showVerdict(response.data, selectedText);
  } catch (error) {
    setStatus(error.message || 'Something went wrong.', 'error');
  } finally {
    checkBtn.disabled = false;
  }
});
