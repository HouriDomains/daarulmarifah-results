/**
 * Bridge between the school website staff portal and this spreadsheet.
 *
 * Setup (once):
 *   1. Open the school spreadsheet → Extensions → Apps Script.
 *   2. Replace the code with this file.
 *   3. Put the same secret in BRIDGE_SECRET below and in the website's
 *      PORTAL_BRIDGE_SECRET environment variable.
 *   4. Deploy → New deployment → Web app.
 *      Execute as: Me. Who has access: Anyone. (The secret protects the calls.)
 *   5. Copy the web app URL into the website's PORTAL_BRIDGE_URL variable.
 *
 * Each session is a tab named after the session (for example "2027-2028") and
 * holds every term of that session. Config (teachers, classes, settings) lives
 * in the "Portal" tab.
 */

var BRIDGE_SECRET = "PASTE_SECRET_HERE";
var SHEET_NAME = "Sheet1";
var CONFIG_TAB = "Portal";

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (req.secret !== BRIDGE_SECRET) return json({ error: "unauthorized" });

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (req.action === "readConfig") {
      return json({ config: readConfigTab(ss) });
    }
    if (req.action === "readSheet") {
      var tab = targetSheet(ss, req.sheet);
      return json({ tab: tab.getName(), sheet: sheetValues(ss, tab), tabs: sessionTabs(ss) });
    }
    if (req.action === "writeConfig") {
      writeConfigTab(ss, req.rows || []);
      return json({ ok: true });
    }
    if (req.action === "updateCells") {
      updateCells(ss, req.sheet, req.updates || []);
      return json({ ok: true });
    }
    if (req.action === "appendHeaders") {
      appendHeaders(ss, req.sheet, req.headers || []);
      return json({ ok: true });
    }
    if (req.action === "createSheet") {
      return json({ tab: createSessionSheet(ss, String(req.name || ""), req.rows || []) });
    }
    if (req.action === "appendRows") {
      appendRows(ss, req.sheet, req.rows || []);
      return json({ ok: true });
    }
    if (req.action === "renameSheet") {
      renameSheet(ss, String(req.from || ""), String(req.to || ""));
      return json({ ok: true });
    }
    if (req.action === "deleteSheet") {
      deleteSheet(ss, String(req.name || ""));
      return json({ ok: true });
    }
    return json({ error: "unknown-action" });
  } catch (err) {
    return json({ error: String((err && err.message) || err) });
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function targetSheet(ss, name) {
  if (name) {
    var named = ss.getSheetByName(name);
    if (named) return named;
  }
  return ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
}

function sessionTabs(ss) {
  return ss
    .getSheets()
    .map(function (sheet) {
      return sheet.getName();
    })
    .filter(function (name) {
      return name !== CONFIG_TAB;
    });
}

function readConfigTab(ss) {
  var tab = ss.getSheetByName(CONFIG_TAB);
  if (!tab || tab.getLastRow() < 1) return [];
  return tab
    .getRange(1, 1, tab.getLastRow(), 2)
    .getValues()
    .map(function (row) {
      return [
        String(row[0] === null || row[0] === undefined ? "" : row[0]),
        String(row[1] === null || row[1] === undefined ? "" : row[1]),
      ];
    });
}

function writeConfigTab(ss, rows) {
  var tab = ss.getSheetByName(CONFIG_TAB);
  if (!tab) tab = ss.insertSheet(CONFIG_TAB);
  tab.clear();
  if (rows.length === 0) return;
  tab.getRange(1, 1, rows.length, 2).setValues(rows);
}

function sheetValues(ss, sheet) {
  return sheet
    .getDataRange()
    .getValues()
    .map(function (row) {
      return row.map(function (cell) {
        if (cell === null || cell === undefined) return "";
        if (cell instanceof Date) {
          return Utilities.formatDate(cell, ss.getSpreadsheetTimeZone(), "yyyy-MM-dd");
        }
        return String(cell);
      });
    });
}

function isNumeric(text) {
  return text !== "" && !isNaN(Number(text));
}

function updateCells(ss, sheetName, updates) {
  var sheet = targetSheet(ss, sheetName);
  for (var i = 0; i < updates.length; i++) {
    var update = updates[i];
    var value = update.value;
    if (value === null || value === undefined) value = "";
    value = String(value);
    sheet
      .getRange(update.a1)
      .setValue(value === "" ? "" : isNumeric(value) ? Number(value) : value);
  }
}

function appendHeaders(ss, sheetName, headers) {
  if (!headers || headers.length === 0) return;
  var sheet = targetSheet(ss, sheetName);
  var width = sheet.getMaxColumns();
  var row = sheet.getRange(1, 1, 1, width).getValues()[0];
  var lastUsed = 0;
  for (var c = 0; c < row.length; c++) {
    if (String(row[c]).trim() !== "") lastUsed = c + 1;
  }
  var startColumn = lastUsed + 1;
  var needed = startColumn + headers.length - 1;
  if (needed > width) sheet.insertColumnsAfter(width, needed - width);
  sheet.getRange(1, startColumn, 1, headers.length).setValues([headers]);
}

function ensureSize(sheet, rowCount, columnCount) {
  if (sheet.getMaxRows() < rowCount) {
    sheet.insertRowsAfter(sheet.getMaxRows(), rowCount - sheet.getMaxRows());
  }
  if (sheet.getMaxColumns() < columnCount) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), columnCount - sheet.getMaxColumns());
  }
}

function paddedRows(rows, width) {
  return rows.map(function (row) {
    var copy = row.slice(0, width);
    while (copy.length < width) copy.push("");
    return copy;
  });
}

function createSessionSheet(ss, name, rows) {
  if (!name) throw new Error("sheet-name");
  if (ss.getSheetByName(name)) throw new Error("exists");
  var sheet = ss.insertSheet(name);
  if (rows.length === 0) return sheet.getName();
  var width = rows[0].length;
  for (var r = 1; r < rows.length; r++) width = Math.max(width, rows[r].length);
  ensureSize(sheet, rows.length, width);
  sheet.getRange(1, 1, rows.length, width).setValues(paddedRows(rows, width));
  return sheet.getName();
}

function renameSheet(ss, from, to) {
  if (!to) throw new Error("sheet-name");
  if (from === CONFIG_TAB || to === CONFIG_TAB) throw new Error("sheet-protected");
  var sheet = ss.getSheetByName(from);
  if (!sheet) throw new Error("not-found");
  if (from !== to && ss.getSheetByName(to)) throw new Error("exists");
  sheet.setName(to);
}

function deleteSheet(ss, name) {
  if (name === CONFIG_TAB) throw new Error("sheet-protected");
  var sheet = ss.getSheetByName(name);
  if (!sheet) throw new Error("not-found");
  if (ss.getSheets().length <= 1) throw new Error("last-sheet");
  ss.deleteSheet(sheet);
}

function appendRows(ss, sheetName, rows) {
  if (!rows || rows.length === 0) return;
  var sheet = targetSheet(ss, sheetName);
  var width = sheet.getMaxColumns();
  for (var r = 0; r < rows.length; r++) width = Math.max(width, rows[r].length);
  var startRow = sheet.getLastRow() + 1;
  ensureSize(sheet, startRow + rows.length - 1, width);
  sheet.getRange(startRow, 1, rows.length, width).setValues(paddedRows(rows, width));
}
