// Leave blank until a Google Apps Script web app is deployed.
// Paste the /exec URL here to turn on pickup-log submissions.
const SHEET_WEBHOOK_URL = '';

const form = document.querySelector('#pickup');
const MAX_MAILTO = 1800;
let text = '';

document.querySelectorAll('[data-service]').forEach(a => a.addEventListener('click', () => {
  form.elements.service.value = a.dataset.service;
}));

function loggingEnabled() {
  return SHEET_WEBHOOK_URL.trim() !== '';
}

function formatLocalTimestamp(date = new Date()) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  }).format(date);
}

function looksLikeTest(company, items) {
  const fields = [String(company || ''), String(items || '')];
  return fields.some(value => {
    const textValue = value.trim();
    return /^test/i.test(textValue) || /\[test\]/i.test(textValue);
  });
}

function buildSummary(d, items, preparedAt) {
  return `NRG — Pickup planning summary\nPrepared: ${preparedAt}\n\nService: ${d.get('service')}\nOrganization: ${d.get('company')}\nArea: ${d.get('area')}\nNeed it gone by: ${d.get('deadline') || 'Not specified'}\nBuilding access: ${d.get('access')}\nComputers (approx.): ${d.get('computers') || 'Not specified'}\nMonitors (approx.): ${d.get('monitors') || 'Not specified'}\n\nItems and quantities:\n${items}\n\nNext details to prepare: photos and pickup address. Remove hard drives/SSDs before pickup.\n\nThis request is not confirmed until NRG replies. Pickup and acceptance require confirmation.`;
}

function buildMailto(d, preparedAt) {
  const subject = `Pickup request - ${d.get('company')} - need by ${d.get('deadline') || 'flexible'}`;
  const make = items => `mailto:nrgrecovery.va@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildSummary(d, items, preparedAt) + '\n\nPhotos: (attach if available)')}`;
  let items = String(d.get('items'));
  let url = make(items);
  if (url.length > MAX_MAILTO) {
    const note = '… [list shortened — full list in the downloaded summary; please attach it]';
    let lo = 0, hi = items.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (make(items.slice(0, mid) + note).length <= MAX_MAILTO) lo = mid; else hi = mid - 1;
    }
    url = make(items.slice(0, lo) + note);
  }
  return url;
}

function buildLogPayload(d, preparedAt) {
  const company = String(d.get('company') || '');
  const items = String(d.get('items') || '');
  return {
    timestamp: preparedAt,
    service: String(d.get('service') || ''),
    organization: company,
    area: String(d.get('area') || ''),
    needBy: String(d.get('deadline') || ''),
    buildingAccess: String(d.get('access') || ''),
    computers: String(d.get('computers') || ''),
    monitors: String(d.get('monitors') || ''),
    items,
    isTest: looksLikeTest(company, items)
  };
}

function logPickup(payload) {
  const url = SHEET_WEBHOOK_URL.trim();
  if (!url) return;
  // A hidden form POST reaches an Apps Script web app without a CORS preflight.
  // A failed or blocked request must not affect the summary, email, or download.
  const frameName = 'nrg-pickup-log';
  let frame = document.querySelector(`iframe[name="${frameName}"]`);
  if (!frame) {
    frame = document.createElement('iframe');
    frame.name = frameName;
    frame.title = 'Pickup log';
    frame.hidden = true;
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    document.body.appendChild(frame);
  }
  const poster = document.createElement('form');
  poster.method = 'POST';
  poster.action = url;
  poster.target = frameName;
  poster.acceptCharset = 'UTF-8';
  poster.hidden = true;
  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = 'payload';
  input.value = JSON.stringify(payload);
  poster.appendChild(input);
  document.body.appendChild(poster);
  poster.submit();
  poster.remove();
}

function applyLoggingCopy() {
  if (!loggingEnabled()) return;

  const availability = document.querySelector('#availability-note');
  if (availability) {
    availability.replaceChildren(
      document.createTextNode('Online booking is not open yet. Creating a summary submits these details to NRG for review. It does not confirm a pickup. You can also email the summary to '),
      Object.assign(document.createElement('a'), { href: 'mailto:nrgrecovery.va@gmail.com', textContent: 'nrgrecovery.va@gmail.com' }),
      document.createTextNode(' from your own email app.')
    );
  }

  const storage = document.querySelector('#storage-note');
  if (storage) {
    storage.textContent = 'Creating a summary submits these details to NRG’s pickup log. If that log can’t be reached, you can still email or download the summary here.';
  }

  const resultNote = document.querySelector('#result-note');
  if (resultNote) {
    resultNote.textContent = 'The email button opens your own email app with this request filled in. Review it, attach photos if you have them, and press send. The email is sent only if you send it. Creating the summary also submits these details to NRG’s pickup log.';
  }
}

applyLoggingCopy();

form.addEventListener('submit', e => {
  e.preventDefault();
  const d = new FormData(form);
  const preparedAt = formatLocalTimestamp();
  text = buildSummary(d, d.get('items'), preparedAt);
  document.querySelector('#summary').textContent = text;
  document.querySelector('#email-request').href = buildMailto(d, preparedAt);
  const result = document.querySelector('#result');
  result.hidden = false;
  result.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest'});
  try {
    logPickup(buildLogPayload(d, preparedAt));
  } catch (err) {
    // Summary, email, and download stay available if logging fails.
  }
});

document.querySelector('#download').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([text], {type: 'text/plain'}));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'NRG-pickup-summary.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
