/**
 * NRG pickup request log.
 *
 * Paste this file into a Google Sheet's Apps Script editor, then deploy it as a
 * web app. The website posts one JSON object per "Create pickup summary" click.
 * This script appends one row to the "Pickup Requests" tab.
 *
 * Columns:
 * Timestamp | Service | Organization | Area | Need By | Building Access |
 * Computers | Monitors | Items | Is Test
 *
 * Count real requests with rows where Is Test is FALSE. Submissions whose
 * organization or item list starts with TEST, or contains [TEST], are stored
 * with Is Test = TRUE so they stay visible and can be left out of pickup counts.
 *
 * Setup:
 * 1. Create a Google Sheet.
 * 2. Extensions → Apps Script. Replace the default code with this file and save.
 * 3. Optional: run setup() once to create the Pickup Requests tab and header row.
 * 4. Deploy → New deployment → Web app.
 *    Execute as: Me
 *    Who has access: Anyone
 * 5. Copy the web app URL (it ends in /exec).
 * 6. In app.js, set SHEET_WEBHOOK_URL to that URL and publish the site.
 *    Leave SHEET_WEBHOOK_URL blank to keep logging off.
 *
 * The web app URL is visible in the page source once it is configured. This
 * script only appends the columns above. It does not read the sheet back to
 * the website.
 */

const SHEET_NAME = 'Pickup Requests';
const HEADERS = [
  'Timestamp',
  'Service',
  'Organization',
  'Area',
  'Need By',
  'Building Access',
  'Computers',
  'Monitors',
  'Items',
  'Is Test'
];

function setup() {
  getSheet_();
}

function doGet() {
  return json_({ ok: true, service: 'nrg-pickup-log' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const data = readPayload_(e);
    const sheet = getSheet_();
    const isTest = isTest_(data);
    sheet.appendRow([
      cell_(data.timestamp),
      cell_(data.service),
      cell_(data.organization),
      cell_(data.area),
      cell_(data.needBy),
      cell_(data.buildingAccess),
      cell_(data.computers),
      cell_(data.monitors),
      cell_(data.items),
      isTest
    ]);
    return json_({ ok: true, isTest: isTest });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function readPayload_(e) {
  if (e && e.parameter && e.parameter.payload) {
    return JSON.parse(e.parameter.payload);
  }
  if (e && e.postData && e.postData.contents) {
    const raw = String(e.postData.contents);
    try {
      return JSON.parse(raw);
    } catch (err) {
      return {};
    }
  }
  return {};
}

function isTest_(data) {
  if (data && (data.isTest === true || data.isTest === 'TRUE' || data.isTest === 'true')) {
    return true;
  }
  const company = String((data && data.organization) || '');
  const items = String((data && data.items) || '');
  return [company, items].some(function (value) {
    const text = value.trim();
    return /^test/i.test(text) || /\[test\]/i.test(text);
  });
}

function cell_(value) {
  return value == null ? '' : String(value);
}

function getSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  const header = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  if (!header[0]) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }
  return sheet;
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
