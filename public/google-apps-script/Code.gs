/**
 * Google Apps Script — Automail Reindeering II: Giao thời
 * Tự động đánh mã vé (RDR-XXX) qua webhook, ghi mã vé về Sheet,
 * đánh dấu trạng thái ĐANG GỬI chống trùng, và gửi email xác nhận cho khách.
 */

// Giá trị được nạp lại mỗi lần chạy để đổi Thuộc tính tập lệnh là có hiệu lực ngay.
var WEBHOOK_URL = "";
var WEBHOOK_SECRET = "";
var SHEET_NAME = "";
var SPREADSHEET_ID = "";

function loadConfig_() {
  var props = PropertiesService.getScriptProperties();
  WEBHOOK_URL = props.getProperty("WEBHOOK_URL") || "";
  WEBHOOK_SECRET = props.getProperty("WEBHOOK_SECRET") || "";
  SHEET_NAME = props.getProperty("SHEET_NAME") || "Câu trả lời biểu mẫu 1";
  SPREADSHEET_ID = props.getProperty("SPREADSHEET_ID") || "";
}
var PROJECT_NAME = "Reindeering II: Giao thời";
var TICKET_PRICE = 0;
var ADMIN_EMAIL = "nguyenkhuyenspecial@gmail.com";
var IN_PROGRESS = "ĐANG GỬI";

var HEADERS = {
  timestamp: "Dấu thời gian",
  email: "Email cá nhân",
  guestName: "Họ và tên của bạn",
  phone: "Số điện thoại liên hệ",
  quantity: "Số lượng vé bạn muốn mua",
  note: "Bạn có câu hỏi…",
  statusGmail: "Trạng thái gửi mail",
  noteSystem: "Ghi chú hệ thống",
  deliverySlot: "Khung giờ giao hàng",
  address: "Địa chỉ nhà",
};

var OUT = {
  codes: "Mã vé (hệ thống)",
  status: "Trạng thái gửi mail",
  warnings: "Cảnh báo",
};

// Tiêu đề form có thể thay đổi đôi chút; dò theo từ khoá để không vỡ khi đổi chữ.
var COLUMN_PATTERNS = {
  timestamp: /dấu thời gian|timestamp/i,
  email: /e-?mail/i,
  guestName: /họ (và )?tên|tên khách|họ tên/i,
  phone: /[đĐ]iện thoại|sđt|phone/i,
  quantity: /số lượng/i,
  note: /câu hỏi|ghi chú/i,
  deliverySlot: /khung giờ|giờ giao/i,
  address: /[đĐ]ịa chỉ/i,
};

function columnIndex_(headers, exactName, pattern) {
  var exact = findCol_(headers, exactName);
  if (exact > 0) return exact - 1;
  if (!pattern) return -1;
  for (var i = 0; i < headers.length; i++) {
    var header = String(headers[i] == null ? "" : headers[i]).trim();
    if (header && pattern.test(header)) return i;
  }
  return -1;
}

function config_() {
  loadConfig_();
  if (!WEBHOOK_URL) throw new Error("Chưa cấu hình WEBHOOK_URL trong Thuộc tính tập lệnh.");
  if (!WEBHOOK_SECRET) throw new Error("Chưa cấu hình WEBHOOK_SECRET trong Thuộc tính tập lệnh.");

  var book = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  if (!book) throw new Error("Không mở được bảng tính. Hãy mở Apps Script từ Google Sheet.");
  var sheet = SHEET_NAME ? book.getSheetByName(SHEET_NAME) : book.getSheets()[0];
  if (!sheet) throw new Error('Không tìm thấy tab "' + SHEET_NAME + '".');

  return { sheet: sheet, lastRow: sheet.getLastRow() };
}

function setup() {
  var cfg = config_();
  var sheet = cfg.sheet;
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  var systemColumns = [OUT.codes, OUT.status, OUT.warnings];
  for (var s = 0; s < systemColumns.length; s++) {
    if (findCol_(headers, systemColumns[s]) < 0) {
      // Ghi rõ chỉ số cột: getLastColumn() không cập nhật ngay sau insertColumnAfter.
      lastCol += 1;
      sheet.insertColumnAfter(lastCol - 1);
      sheet.getRange(1, lastCol).setValue(systemColumns[s]);
      headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    }
  }
  headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var missing = [];
  var keys = Object.keys(COLUMN_PATTERNS);
  var phoneIdx = -1;
  for (var i = 0; i < keys.length; i++) {
    var key = keys[i];
    var idx = columnIndex_(headers, HEADERS[key], COLUMN_PATTERNS[key]);
    if (key === "phone") phoneIdx = idx;
    if (idx < 0 && key !== "deliverySlot" && key !== "address") missing.push(HEADERS[key]);
    Logger.log(key + " → " + (idx < 0 ? "KHÔNG THẤY" : 'cột "' + headers[idx] + '"'));
  }
  if (missing.length) {
    throw new Error("Thiếu cột bắt buộc: " + missing.join(", ") + ". Hãy kiểm tra tiêu đề ở dòng 1.");
  }

  // Giữ số điện thoại dạng chữ để không mất số 0 ở đầu.
  if (phoneIdx >= 0) {
    var bodyRows = Math.max(sheet.getMaxRows() - 1, 1);
    sheet.getRange(2, phoneIdx + 1, bodyRows, 1).setNumberFormat("@");
  }

  Logger.log("Đã tạo cột hệ thống thành công.");
}

function processRow_(sheet, row, allowInProgress) {
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var values = sheet.getRange(row, 1, 1, lastCol).getValues()[0];

  var col = {
    timestamp: columnIndex_(headers, HEADERS.timestamp, COLUMN_PATTERNS.timestamp),
    email: columnIndex_(headers, HEADERS.email, COLUMN_PATTERNS.email),
    guestName: columnIndex_(headers, HEADERS.guestName, COLUMN_PATTERNS.guestName),
    phone: columnIndex_(headers, HEADERS.phone, COLUMN_PATTERNS.phone),
    quantity: columnIndex_(headers, HEADERS.quantity, COLUMN_PATTERNS.quantity),
    note: columnIndex_(headers, HEADERS.note, COLUMN_PATTERNS.note),
    deliverySlot: columnIndex_(headers, HEADERS.deliverySlot, COLUMN_PATTERNS.deliverySlot),
    address: columnIndex_(headers, HEADERS.address, COLUMN_PATTERNS.address),
  };
  var getStr = function (key) {
    var i = col[key];
    return i < 0 ? "" : String(values[i] == null ? "" : values[i]).trim();
  };
  var setCell = function (name, value) {
    var c = findCol_(headers, name);
    if (c > 0) sheet.getRange(row, c).setValue(value);
  };

  var statusCol = findCol_(headers, OUT.status);
  var status = statusCol > 0 ? String(values[statusCol - 1] == null ? "" : values[statusCol - 1]).trim() : "";
  var shouldRetry = status.indexOf("LỖI") === 0 || (allowInProgress && status === IN_PROGRESS);
  if (status !== "" && !shouldRetry) return;

  var tsValue = col.timestamp < 0 ? "" : values[col.timestamp];
  var timestamp = tsValue instanceof Date
    ? tsValue.toISOString()
    : String(tsValue == null ? "" : tsValue).trim();
  var email = getStr("email");
  var name = getStr("guestName");
  var phone = normalizePhone_(getStr("phone"));
  var quantityStr = getStr("quantity");
  var note = getStr("note");
  var deliverySlot = getStr("deliverySlot");
  var address = getStr("address");

  if (!name) {
    setCell(OUT.status, "LỖI: Thiếu tên khách");
    return;
  }

  var quantity = 1;
  if (quantityStr && !isNaN(Number(quantityStr))) {
    quantity = Math.max(1, Math.min(50, Math.trunc(Number(quantityStr))));
  }

  // Đánh dấu đang gửi trước khi gọi webhook để tránh gửi trùng nếu script bị gián đoạn.
  setCell(OUT.status, IN_PROGRESS);
  SpreadsheetApp.flush();

  var codes = [];
  try {
    var response = UrlFetchApp.fetch(WEBHOOK_URL, {
      method: "post",
      contentType: "application/json",
      headers: { "x-sheets-secret": WEBHOOK_SECRET },
      payload: JSON.stringify({
        rows: [{
          sourceKey: timestamp || ("row-" + row),
          guestName: name,
          phone: phone,
          email: email,
          quantity: quantity,
          note: note,
        }],
      }),
      muteHttpExceptions: true,
    });

    var code = response.getResponseCode();
    var body = response.getContentText();
    var data;
    try { data = JSON.parse(body); } catch (e) { data = { error: body }; }

    if (code < 200 || code >= 300) {
      setCell(OUT.status, "LỖI: Webhook " + code + " " + (data && data.error ? data.error : ""));
      return;
    }

    if (data.results && data.results.length) {
      codes = data.results[0].codes || [];
    } else if (data.codes && data.codes.length) {
      codes = data.codes;
    } else if (data.groups && data.groups.length) {
      data.groups.forEach(function (g) {
        if (g.codes) codes = codes.concat(g.codes);
      });
    }
  } catch (e) {
    setCell(OUT.status, "LỖI: " + e.message);
    return;
  }

  if (codes && codes.length > 0) {
    setCell(OUT.codes, codes.join(", "));
    sendConfirmationEmails_(codes, email, name, phone, quantity, note, deliverySlot, address);
    setCell(OUT.status, "Đã gửi (" + codes.length + " vé)");
  } else {
    setCell(OUT.status, "LỖI: Webhook không trả mã vé");
  }
}

function sendConfirmationEmails_(codes, email, name, phone, quantity, note, deliverySlot, address) {
  var subject = "Xác nhận đặt vé – " + PROJECT_NAME;
  var lines = [
    "<p>Kính gửi <b>" + escapeHtml_(name) + "</b>,</p>",
    "<p>Cảm ơn bạn đã đặt vé cho <b>" + PROJECT_NAME + "</b>.</p>",
    "<ul>",
    "<li><b>Số điện thoại:</b> " + escapeHtml_(phone || "—") + "</li>",
    "<li><b>Email:</b> " + escapeHtml_(email || "—") + "</li>",
    "<li><b>Số lượng vé:</b> " + quantity + " vé</li>",
    "<li><b>Mã vé:</b><br/>" + codes.map(function (c) { return "<code>" + escapeHtml_(c) + "</code>"; }).join("<br/>") + "</li>",
  ];
  if (deliverySlot) lines.push("<li><b>Khung giờ giao hàng:</b> " + escapeHtml_(deliverySlot) + "</li>");
  if (address) lines.push("<li><b>Địa chỉ giao hàng:</b> " + escapeHtml_(address) + "</li>");
  lines.push("</ul>");
  if (note) lines.push("<p><b>Ghi chú:</b> " + escapeHtml_(note) + "</p>");
  lines.push("<p>Mỗi mã vé tương ứng 1 phần nước, dùng 1 lần tại quầy.</p>");

  var html = lines.join("\n");
  var plain = stripHtml_(html);

  if (email) {
    MailApp.sendEmail({ to: email, subject: subject, plainBody: plain, htmlBody: html });
  } else {
    MailApp.sendEmail({ to: ADMIN_EMAIL, subject: "[CLB] " + subject + " - " + name, plainBody: plain, htmlBody: html });
  }
}

function normalizePhone_(value) {
  var s = String(value == null ? "" : value).replace(/[\s.\-()]/g, "");
  if (/^84\d{9}$/.test(s)) s = "0" + s.slice(2);
  if (/^[235789]\d{8}$/.test(s)) s = "0" + s;
  return s;
}

function escapeHtml_(value) {
  return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function stripHtml_(html) {
  if (!html) return "";
  return String(html).replace(/<[^>]*>/g, "\n").replace(/&nbsp;/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function findCol_(headers, name) {
  for (var i = 0; i < headers.length; i++) {
    if (headers[i] && String(headers[i]).trim() === name) return i + 1;
  }
  return -1;
}

function syncAndSend() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    var cfg = config_();
    var sheet = cfg.sheet;
    var lastRow = cfg.lastRow;
    if (lastRow < 2) return;
    for (var row = 2; row <= lastRow; row++) {
      processRow_(sheet, row, false);
    }
  } catch (e) {
    Logger.log("syncAndSend error: " + e);
  } finally {
    lock.releaseLock();
  }
}

function retryFailedRows() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    var cfg = config_();
    var sheet = cfg.sheet;
    var lastRow = cfg.lastRow;
    if (lastRow < 2) return;
    for (var row = 2; row <= lastRow; row++) {
      processRow_(sheet, row, true);
    }
  } catch (e) {
    Logger.log("retryFailedRows error: " + e);
  } finally {
    lock.releaseLock();
  }
}

function installRetryTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "retryFailedRows") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("retryFailedRows").timeBased().everyMinutes(15).create();
  Logger.log("Đã cài trigger tự động thử lại mỗi 15 phút.");
}

function installFormTrigger() {
  loadConfig_();
  var book = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  if (!book) throw new Error("Hãy mở Apps Script từ Google Sheet (Tiện ích mở rộng → Apps Script).");

  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "syncAndSend") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("syncAndSend").forSpreadsheet(book).onFormSubmit().create();
  Logger.log("Đã cài trigger chạy syncAndSend mỗi khi có phản hồi mới.");
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Vé Reindeering")
    .addItem("Đồng bộ & gửi vé", "syncAndSend")
    .addItem("Thử lại dòng lỗi", "retryFailedRows")
    .addItem("Cài trigger phản hồi mới", "installFormTrigger")
    .addItem("Cài tự động thử lại (15 phút)", "installRetryTrigger")
    .addToUi();
}

function testWebhook() {
  var cfg = config_();
  var sheet = cfg.sheet;
  if (sheet.getLastRow() < 2) return;
  processRow_(sheet, 2, true);
  Logger.log("Đã test webhook cho dòng 2.");
}
