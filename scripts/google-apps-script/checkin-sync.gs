/**
 * ============================================================================
 *  Reindeering II: Giao thời — Đồng bộ CHECK-IN từ Google Sheet → Web
 * ============================================================================
 *  Script CHỈ ĐỌC sheet "2.DATA_CHECKIN" (không ghi gì lên sheet) và gửi các
 *  vé đã ở trạng thái "ĐÃ CHECK-IN" về web để tick check-in.
 *
 *  Cách hoạt động:
 *    1. Tìm dòng tiêu đề (trong 15 dòng đầu) có các cột:
 *         - "VỊ TRÍ GHẾ"            (ví dụ: GIAO THỜI - 01)
 *         - "TÌNH TRẠNG CHECK IN"   (CHƯA CHECK-IN / ĐÃ CHECK-IN)
 *    2. Với mỗi dòng có trạng thái "ĐÃ CHECK-IN":
 *         - Đổi "GIAO THỜI - 01" → "RDR-1" (bỏ số 0 ở đầu, giữ đúng quy ước web)
 *         - Gửi danh sách mã lên web (POST /api/integrations/checkin)
 *    3. Web tự bỏ qua mã đã check-in trước đó → chạy lại nhiều lần vẫn an toàn.
 *
 *  CÀI ĐẶT (làm 1 lần):
 *    - Tạo Apps Script (gắn với sheet hoặc dự án độc lập) rồi dán file này vào Code.gs.
 *    - Project Settings (⚙) → Script properties → thêm:
 *        CHECKIN_SPREADSHEET_ID = <ID bảng tính> (chỉ cần khi dùng script độc lập)
 *        CHECKIN_WEBHOOK_URL    = https://<domain-web>/api/integrations/checkin
 *        CHECKIN_WEBHOOK_SECRET = <đúng bằng biến SHEETS_WEBHOOK_SECRET trên web>
 *      (Hoặc ghi trực tiếp vào CONFIG bên dưới, nhưng nên dùng Script properties.)
 *    - Chạy hàm `previewCheckin()` để xem trước mã vé đọc được (không gửi gì).
 *    - Chạy hàm `testWebhookConnection()` để kiểm tra URL + secret (không đổi dữ liệu).
 *    - Chạy hàm `syncCheckinToWeb()` để đồng bộ thử.
 *    - Chạy hàm `setupCheckinTrigger()` một lần để tự đồng bộ mỗi phút.
 * ============================================================================
 */

var CONFIG = {
  // Tên sheet chứa dữ liệu check-in.
  SHEET_NAME: "2.DATA_CHECKIN",

  // Để trống nếu script gắn trực tiếp với bảng tính (container-bound).
  // Nếu là script độc lập (standalone), điền ID bảng tính.
  SPREADSHEET_ID: "",

  // URL web mặc định. Có thể đổi bằng Script property CHECKIN_WEBHOOK_URL.
  WEBHOOK_URL: "https://reindeering-ii.vercel.app/api/integrations/checkin",

  // KHÔNG nên ghi cứng secret ở đây; hãy đặt trong Script properties.
  // Mã bí mật dùng chung với web (giống SHEETS_WEBHOOK_SECRET).
  WEBHOOK_SECRET: "",

  // Số mã gửi theo mỗi request (web nhận tối đa 1000 mã/lần).
  BATCH_SIZE: 200,
  MAX_ROWS: 5000,

  // Tên Script properties được ưu tiên đọc.
  PROP_URL: "CHECKIN_WEBHOOK_URL",
  PROP_SECRET: "CHECKIN_WEBHOOK_SECRET",
  PROP_SPREADSHEET_ID: "CHECKIN_SPREADSHEET_ID"
};

/**
 * Chuyển text có dấu tiếng Việt về dạng không dấu, in hoa, gọn khoảng trắng.
 * "GIAO THỜI - 01" → "GIAO THOI 01"; "ĐÃ CHECK-IN" → "DA CHECK IN".
 */
function normKey_(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

/**
 * Trạng thái "ĐÃ CHECK-IN" hay chưa?
 * Chấp nhận "ĐÃ CHECK-IN", "ĐÃ CHECK IN", "đã check-in", checkbox TRUE.
 */
function isCheckedInStatus_(value) {
  if (value === true) return true;
  var key = normKey_(value);
  if (!key) return false;
  if (key.indexOf("CHUA") === 0) return false;
  return /^DA\b/.test(key) || /^CHECKED\b/.test(key);
}

/**
 * Đổi giá trị cột "VỊ TRÍ GHẾ" thành mã vé của web.
 *   "GIAO THỜI - 01" → "RDR-1"
 *   "GIAO THỜI - 10" → "RDR-10"
 *   "GIAO THỜI - 007"/"RDR-001" → "RDR-7"/"RDR-1"
 *   "GIAO THỜI - 00" → "RDR-0"
 * Trả về "" nếu không nhận dạng được.
 */
function toWebTicketCode_(value) {
  if (value === null || value === undefined) return "";
  var text = String(value).trim();
  if (!text) return "";

  var flat = normKey_(text).replace(/\s+/g, " ");
  var direct = flat.match(/^(?:GIAO THOI|RDR)\s*0*(\d{1,6})$/);
  if (direct) return "RDR-" + String(Number(direct[1]));

  // Ô chỉ chứa số (ví dụ người nhập gõ tắt "14" hoặc "014").
  var numeric = flat.match(/^0*(\d{1,6})$/);
  if (numeric) return "RDR-" + String(Number(numeric[1]));

  // Ít gặp: giá trị có thêm chữ nhưng vẫn bắt đầu bằng GIAO THOI/RDR và kết thúc bằng số.
  if (/^(?:GIAO THOI|RDR)\b/.test(flat)) {
    var tail = flat.match(/0*(\d{1,6})$/);
    if (tail) return "RDR-" + String(Number(tail[1]));
  }
  return "";
}

function getSetting_(propKey, legacyPropKey, fallback) {
  var props = PropertiesService.getScriptProperties();
  var fromProps = (propKey && props.getProperty(propKey)) || "";
  if (!fromProps && legacyPropKey) fromProps = props.getProperty(legacyPropKey) || "";
  var value = fromProps || fallback || "";
  return String(value).trim();
}

function getWebhookUrl_() {
  return getSetting_(CONFIG.PROP_URL, "WEBHOOK_URL", CONFIG.WEBHOOK_URL);
}

function getWebhookSecret_() {
  return getSetting_(CONFIG.PROP_SECRET, "WEBHOOK_SECRET", CONFIG.WEBHOOK_SECRET);
}

function openTargetSheet_() {
  var spreadsheetId = getSetting_(CONFIG.PROP_SPREADSHEET_ID, "", CONFIG.SPREADSHEET_ID);
  var ss = spreadsheetId
    ? SpreadsheetApp.openById(spreadsheetId)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      'Không mở được bảng tính. Nếu script không gắn với sheet, hãy điền CONFIG.SPREADSHEET_ID.',
    );
  }
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) {
    throw new Error('Không tìm thấy sheet "' + CONFIG.SHEET_NAME + '".');
  }
  return sheet;
}

/**
 * Đọc dữ liệu sheet (chỉ đọc) và trích các mã vé đã check-in.
 * Tự tìm dòng tiêu đề và cột theo tên nên không phụ thuộc vị trí cột cố định.
 */
function readCheckinData_() {
  var sheet = openTargetSheet_();
  var lastRow = Math.min(sheet.getLastRow(), CONFIG.MAX_ROWS);
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) {
    return { headerRow: -1, checkedRowCount: 0, codes: [], invalidSeats: [] };
  }

  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();

  var headerRow = -1;
  var seatCol = -1;
  var statusCol = -1;
  var scanRows = Math.min(values.length, 15);

  for (var r = 0; r < scanRows; r++) {
    var row = values[r];
    var curSeat = -1;
    var curStatus = -1;
    for (var c = 0; c < row.length; c++) {
      var key = normKey_(row[c]);
      if (!key) continue;
      if (curStatus === -1 && key.indexOf("TINH TRANG CHECK") === 0) curStatus = c;
      if (curSeat === -1 && key.indexOf("VI TRI GHE") === 0) curSeat = c;
    }
    // Ưu tiên dòng có cả 2 cột "VỊ TRÍ GHẾ" + "TÌNH TRẠNG CHECK IN".
    if (curSeat !== -1 && curStatus !== -1) {
      headerRow = r;
      seatCol = curSeat;
      statusCol = curStatus;
      break;
    }
  }

  if (headerRow === -1) {
    throw new Error(
      'Không tìm thấy dòng tiêu đề có cả "VỊ TRÍ GHẾ" và "TÌNH TRẠNG CHECK IN" trong 15 dòng đầu của sheet "' +
        CONFIG.SHEET_NAME +
        '".',
    );
  }

  var checkedRowCount = 0;
  var invalidSeats = [];
  var seen = Object.create(null);
  var codes = [];

  for (var i = headerRow + 1; i < values.length; i++) {
    var dataRow = values[i];
    if (!dataRow || isBlankRow_(dataRow)) continue;

    var status = dataRow[statusCol];
    if (!isCheckedInStatus_(status)) continue;

    checkedRowCount += 1;
    var seat = dataRow[seatCol];
    var code = toWebTicketCode_(seat);
    if (!code) {
      invalidSeats.push({ row: i + 1, seat: String(seat == null ? "" : seat) });
      continue;
    }
    if (!seen[code]) {
      seen[code] = true;
      codes.push(code);
    }
  }

  return {
    headerRow: headerRow + 1,
    seatColumn: seatCol + 1,
    statusColumn: statusCol + 1,
    checkedRowCount: checkedRowCount,
    codes: codes,
    invalidSeats: invalidSeats,
  };
}

function isBlankRow_(row) {
  for (var i = 0; i < row.length; i++) {
    if (String(row[i] == null ? "" : row[i]).trim() !== "") return false;
  }
  return true;
}

function postCheckinBatch_(url, secret, codes) {
  var response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: { "x-sheets-secret": secret },
    payload: JSON.stringify({ codes: codes }),
    muteHttpExceptions: true,
    followRedirects: true,
  });

  var status = response.getResponseCode();
  var text = response.getContentText();
  var json = null;
  try {
    json = JSON.parse(text);
  } catch (err) {
    json = null;
  }

  if (status !== 200 || !json || json.ok !== true) {
    var reason = json && json.error ? json.error : text.slice(0, 300);
    throw new Error("Web trả lỗi (HTTP " + status + "): " + reason);
  }
  return json;
}

/**
 * Hàm chính — chạy mỗi phút (time-driven trigger) hoặc chạy tay để test.
 * Chỉ đọc sheet, không ghi gì lên sheet.
 */
function syncCheckinToWeb() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    console.warn("Bỏ qua lượt đồng bộ vì lượt trước chưa xong.");
    return { ok: false, skipped: true };
  }

  try {
    var url = getWebhookUrl_();
    var secret = getWebhookSecret_();
    if (!url) {
      throw new Error(
        "Chưa cấu hình CHECKIN_WEBHOOK_URL (Script property hoặc CONFIG.WEBHOOK_URL).",
      );
    }
    if (!secret) {
      throw new Error(
        "Chưa cấu hình CHECKIN_WEBHOOK_SECRET (Script property, phải trùng SHEETS_WEBHOOK_SECRET trên web).",
      );
    }

    var data = readCheckinData_();
    if (data.invalidSeats.length > 0) {
      console.warn(
        "Bỏ qua " +
          data.invalidSeats.length +
          " dòng ĐÃ CHECK-IN nhưng không đọc được mã vé (VỊ TRÍ GHẾ): " +
          JSON.stringify(data.invalidSeats.slice(0, 10)),
      );
    }

    if (data.codes.length === 0) {
      console.log("Sheet chưa có vé nào ở trạng thái ĐÃ CHECK-IN. Không gửi request.");
      return { ok: true, sent: 0, checkedIn: 0, alreadyCheckedIn: 0, notFound: 0, failed: 0 };
    }

    var summary = {
      ok: true,
      sent: 0,
      checkedIn: [],
      alreadyCheckedIn: [],
      notFound: [],
      failed: [],
    };

    for (var i = 0; i < data.codes.length; i += CONFIG.BATCH_SIZE) {
      var batch = data.codes.slice(i, i + CONFIG.BATCH_SIZE);
      var result = postCheckinBatch_(url, secret, batch);
      summary.sent += batch.length;
      summary.checkedIn = summary.checkedIn.concat(result.checkedIn || []);
      summary.alreadyCheckedIn = summary.alreadyCheckedIn.concat(result.alreadyCheckedIn || []);
      summary.notFound = summary.notFound.concat(result.notFound || []);
      summary.failed = summary.failed.concat(result.failed || []);
    }

    console.log(
      "Đồng bộ xong: gửi " +
        summary.sent +
        " mã · check-in mới " +
        summary.checkedIn.length +
        " · đã check-in trước đó " +
        summary.alreadyCheckedIn.length +
        " · không tìm thấy trên web " +
        summary.notFound.length +
        " · lỗi " +
        summary.failed.length +
        ".",
    );
    if (summary.notFound.length > 0) {
      console.warn("Mã không có trên web: " + summary.notFound.slice(0, 30).join(", "));
    }
    if (summary.failed.length > 0) {
      console.error("Mã lỗi: " + JSON.stringify(summary.failed.slice(0, 20)));
    }

    summary.ok = summary.failed.length === 0;
    return summary;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Xem trước dữ liệu đọc được từ sheet — KHÔNG gửi request nào lên web.
 * Dùng để kiểm tra tên cột / cách đổi mã trước khi bật trigger.
 */
function previewCheckin() {
  var data = readCheckinData_();
  console.log(
    "Header ở dòng " +
      data.headerRow +
      " · cột VỊ TRÍ GHẾ: " +
      data.seatColumn +
      " · cột TÌNH TRẠNG CHECK IN: " +
      data.statusColumn,
  );
  console.log(
    "Số dòng ĐÃ CHECK-IN: " +
      data.checkedRowCount +
      " · số mã vé hợp lệ (đã bỏ trùng): " +
      data.codes.length,
  );
  if (data.invalidSeats.length > 0) {
    console.warn("Dòng không đổi được mã: " + JSON.stringify(data.invalidSeats.slice(0, 20)));
  }
  console.log("Ví dụ mã sẽ gửi: " + data.codes.slice(0, 20).join(", "));
  return data;
}

/**
 * Cài trigger tự động đồng bộ mỗi 1 phút (xoá trigger cũ cùng tên trước).
 * Chạy hàm này 1 lần sau khi đã test syncCheckinToWeb thành công.
 */
function setupCheckinTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "syncCheckinToWeb") {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger("syncCheckinToWeb").timeBased().everyMinutes(1).create();
  console.log("Đã bật đồng bộ check-in tự động mỗi 1 phút.");
}

/**
 * Kiểm tra kết nối tới web mà không thay đổi dữ liệu thật.
 * Gửi một mã không tồn tại ("RDR-999999"); web trả ok + notFound nghĩa là
 * URL và secret đã đúng.
 */
function testWebhookConnection() {
  var url = getWebhookUrl_();
  var secret = getWebhookSecret_();
  if (!url) throw new Error("Chưa cấu hình CHECKIN_WEBHOOK_URL.");
  if (!secret) throw new Error("Chưa cấu hình CHECKIN_WEBHOOK_SECRET.");
  var result = postCheckinBatch_(url, secret, ["RDR-999999"]);
  console.log("Kết nối web OK: " + JSON.stringify(result));
  return result;
}

/**
 * Tắt trigger đồng bộ check-in tự động.
 */
function removeCheckinTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  var removed = 0;
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "syncCheckinToWeb") {
      ScriptApp.deleteTrigger(triggers[i]);
      removed += 1;
    }
  }
  console.log("Đã tắt " + removed + " trigger đồng bộ check-in.");
}
