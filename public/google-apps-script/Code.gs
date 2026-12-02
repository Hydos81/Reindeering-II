/**
 * Google Apps Script — Automail Reindeering II: Giao thời
 * Tự động tính phí ship, gửi mail xác nhận đặt vé cho khách,
 * gửi mail cảnh báo cho CLB khi thời gian/địa điểm không phù hợp.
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

/* ===================== 1. CẤU HÌNH ===================== */
var CONFIG = {
  // Tên tab chứa câu trả lời của form
  SHEET_NAME: 'Câu trả lời biểu mẫu 1',

  // Địa chỉ xuất phát để tính ship (trường)
  ORIGIN: '2A Đặng Xuân Bảng, Cẩm Lệ, Đà Nẵng, Việt Nam',
  CITY_SUFFIX: ', Đà Nẵng, Việt Nam',
  MAX_PLAUSIBLE_KM: 50,

  CLUB_NAME: 'Nguyen Khuyen Special',
  PROJECT_NAME: 'Reindeering II: Giao thời',
  TICKET_PRICE: 89000, // 89.000đ / vé

  // Email nội bộ CLB nhận mail cảnh báo
  ADMIN_EMAIL: 'nguyenkhuyenspecial@gmail.com',

  // Từ khóa nhận diện lựa chọn
  HOME_KEYWORD: 'nhà',        // nhận tại nhà
  SCHOOL_KEYWORD: 'trường',   // nhận tại trường
  CASH_KEYWORD: 'tiền mặt',   // thanh toán tiền mặt

  // Khi rơi vào trường hợp cảnh báo: gửi mail CLB, KHÔNG gửi xác nhận cho khách
  SEND_CONFIRM_ON_WARNING: false
};

// Logo CLB (base64 PNG, nhúng trực tiếp)
var LOGO_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAABEQAAARECAIAAADz51N0AAAQAElEQVR4Aez9B5wcx33vi3ZVd0/aXSwCc05iAEkAJMAkihSjkiU5yOfax3733Xve/Zx7fGyJURLlIMuygm3ZyomKVCQpRomZYibFBJIAARAAA0gCRM6bJnZ31ftV10zvbAJ2F7s7M4vf4Le11ZXrW9XV9e/aXchT+SEBEiABEiABEiABEiABEiCBFiQgHX5IgATGQIBJSYAESIAESIAESIAEmoUAjZlmGQm2gwRIgASmIwH2iQRIgARIgAQmkQCNmUmEy6JJgARIgARIgARIYCwEmJYESGBsBGjMjI0XU5MACZAACZAACZAACZAACTQHAYfGTJMMBJtBAiRAAiRAAiRAAiRAAiQwNgI0ZsbGi6n3dwLsPwmQAAmQAAmQAAmQQNMQoDHTNEPBhpAACZDA9CPAHpEACZAACZDAZBKgMTOZdFk2CZAACZAACZAACYyeAFOSAAmMkQCNmTECY3ISIAESIAESIAESIAESIIFmIODwDwA0xzCwFSRAAiRAAiRAAiRAAiRAAmMlwJOZsRJj+v2aADtPAiRAAiRAAiRAAiTQPARozDTPWLAlJEACJDDdCLA/JEACJEACJDCpBGjMTCpeFk4CJEACJEACJEACoyXAdCRAAmMlQGNmrMSYngRIgARIgARIgARIgARIoPEE0AIaM4BAkQAJkAAJkAAJkAAJkAAJtB4BGjOtN2ZsceMIsGYSIAESIAESIAESIIEmIkBjpokGg00hARIggelFgL0hARIgARIggcklQGNmcvmydBIgARIgARIgARIYHQGmIgESGDMBGjNjRsYMJEACJEACJEACJEACJEACjSZg6qcxYyjwiwRIgARIgARIgARIgARIoOUI0JhpuSFjgxtHgDWTAAmQAAmQAAmQAAk0EwEaM800GmwLCZAACUwnAuwLCZAACZAACUwyARozkwyYxZMACZAACZAACZDAaAgwDQmQwNgJ0JgZOzPmIAESIAESIAESIAESIAESaCyBuHYaMzEGOiRAAiRAAiRAAiRAAiRAAq1GgMZMq40Y29s4AqyZBEiABEiABEiABEigqQjQmGmq4WBjSIAESGD6EGBPSIAESIAESGCyCdCYmWzCLJ8ESIAESIAESIAE9k6AKUiABMZBgMbMOKAxCwmQAAmQAAmQAAmQAAmQQCMJ2LppzFgOdEmABEiABEiABEiABEiABFqMAI2ZFhswNrdxBFgzCZAACZAACZAACZBAcxGgMdNc48HWkAAJkMB0IcB+kAAJkAAJkMCkE6AxM+mIWQEJkAAJkAAJkAAJ7I0A40mABMZDgMbMeKgxDwmQAAmQAAmQAAmQAAmQQOMIVGumMVMFwW8kQAIkQAIkQAIkQAIkQAKtRYDGTGuNF1vbOAKsmQRIgARIgARIgARIoMkI0JhpsgFhc0iABEhgehBgL0iABEiABEhg8gnQmJl8xqyBBEiABEiABEiABPZMgLEkQALjIkBjZlzYmIkESIAESIAESIAESIAESKBRBGr10pipkeB3EiABEiABEiABEiABEiCBliJAY6alhouNbRwB1kwCJEACJEACJEACJNBsBGjMNNuIsD0kQAIkMB0IsA8kQAIkQAIkMAUEaMxMAWRWQQIkQAIkQAIkQAJ7IsA4EiCB8RGgMTM+bsxFAiRAAiRAAiRAAiRAAiTQGAJJrTRmEhT0kAAJkAAJkAAJkAAJkAAJtBIBGjOtNFpsa+MIsGYSIAESIAESIAESIIGmI0BjpumGhA0iARIggdYnwB6QAAmQAAmQwFQQoDEzFZRZBwmQAAmQAAmQAAmMTIAxJEAC4yRAY2ac4JiNBEiABEiABEiABEiABEigEQT666Qx08+CPhIgARIgARIgARIgARIggRYiQGOmhQaLTW0cAdZMAiRAAiRAAiRAAiTQfARozDTfmLBFJEACJNDqBNh+EiA';

/* ===================== 2. MẪU EMAIL XÁC NHẬN (KHÁCH) ===================== */
var EMAIL_SUBJECT = '[{{PROJECT_NAME}}] Xác nhận ĐẶT VÉ THÀNH CÔNG - {{HO_TEN}}';

var EMAIL_TEMPLATE = `
<div style="font-family:'Times New Roman',Times,serif;font-size:16px;line-height:1.6;color:#000;max-width:640px;">
  <p>Xin chào, chúng mình là {{CLUB_NAME}}!</p>

  <p>Lời đầu tiên, cho phép chúng mình gửi lời cảm ơn chân thành đến bạn vì đã đặt vé ủng hộ dự án <b><i>“{{PROJECT_NAME}}”</i></b> lần này. Chúng mình gửi email này với mục đích xác nhận bạn đã:</p>

  <p style="text-align:center;color:#ff0000;font-weight:bold;margin:18px 0 6px;">ĐẶT HÀNG THÀNH CÔNG</p>

  <p style="margin-bottom:4px;">Chúng mình xin được nhắc lại thông tin đơn hàng của bạn như sau:</p>
  <ul style="margin-top:4px;">
    <li><b><i>Tên người nhận:</i></b> {{HO_TEN}}</li>
    <li><b><i>Số điện thoại:</i></b> {{SDT}}</li>
    <li><b><i>Địa chỉ nhận hàng:</i></b> {{DIA_CHI}}</li>
    <li><b><i>Thời gian nhận hàng:</i></b> {{THOI_GIAN}}</li>
    <li><b><i>Số lượng vé:</i></b> {{SO_LUONG}} vé</li>
    <li><b><i>Mã vé:</i></b> {{MA_VE}}</li>
    <li><b><i>Phí ship:</i></b> {{PHI_SHIP}}</li>
    <li><b><i>Số tiền cần thanh toán khi nhận hàng:</i></b> <b style="color:#ff0000;">{{TONG_TIEN}}</b></li>
  </ul>

  <p>Khi nhận vé, hãy chuẩn bị sẵn ảnh chụp màn hình email xác nhận{{CUNG_TIEN_MAT}} và đưa cho chúng mình để nhận hàng bạn nhé. Khi check-in vào sự kiện, bạn nhớ mang theo vé vật lý để có thể tham gia sự kiện nhé. Một lần nữa, NKs xin chân thành cảm ơn bạn đã đồng hành cùng | <b>{{PROJECT_NAME}}</b> |</p>

  <p>Trân trọng,<br>{{CLUB_NAME}}</p>

  <p><img src="cid:logo" alt="NK Special" style="display:block;max-width:140px;height:auto;"></p>

  <p>Thông tin liên hệ :<br>
  Fanpage : <a href="https://www.facebook.com/nguyenkhuyenspecial">Nguyen Khuyen special</a> | Facebook<br>
  Email : <a href="mailto:nguyenkhuyenspecial@gmail.com">nguyenkhuyenspecial@gmail.com</a></p>
</div>`;

/*
 * Mẫu email cho vé bán OFFLINE (bán trực tiếp, khách đã thanh toán và nhận vé tại quầy).
 * Không có địa chỉ nhận hàng, thời gian nhận hàng, phí ship và số tiền thanh toán khi nhận hàng.
 */
var EMAIL_TEMPLATE_OFFLINE = `
<div style="font-family:'Times New Roman',Times,serif;font-size:16px;line-height:1.6;color:#000;max-width:640px;">
  <p>Xin chào, chúng mình là {{CLUB_NAME}}!</p>

  <p>Lời đầu tiên, cho phép chúng mình gửi lời cảm ơn chân thành đến bạn vì đã mua vé ủng hộ dự án <b><i>“{{PROJECT_NAME}}”</i></b> lần này. Chúng mình gửi email này để xác nhận bạn đã:</p>

  <p style="text-align:center;color:#ff0000;font-weight:bold;margin:18px 0 6px;">MUA VÉ THÀNH CÔNG</p>

  <p style="margin-bottom:4px;">Thông tin vé của bạn như sau:</p>
  <ul style="margin-top:4px;">
    <li><b><i>Tên người nhận:</i></b> {{HO_TEN}}</li>
    <li><b><i>Số điện thoại:</i></b> {{SDT}}</li>
    <li><b><i>Số lượng vé:</i></b> {{SO_LUONG}} vé</li>
    <li><b><i>Mã vé:</i></b> {{MA_VE}}</li>
  </ul>

  <p>Bạn đã thanh toán trực tiếp khi mua vé. Khi check-in vào sự kiện, bạn nhớ mang theo vé vật lý (hoặc ảnh chụp màn hình email này) để có thể tham gia sự kiện nhé. Một lần nữa, NKs xin chân thành cảm ơn bạn đã đồng hành cùng | <b>{{PROJECT_NAME}}</b> |</p>

  <p>Trân trọng,<br>{{CLUB_NAME}}</p>

  <p><img src="cid:logo" alt="NK Special" style="display:block;max-width:140px;height:auto;"></p>

  <p>Thông tin liên hệ :<br>
  Fanpage : <a href="https://www.facebook.com/nguyenkhuyenspecial">Nguyen Khuyen special</a> | Facebook<br>
  Email : <a href="mailto:nguyenkhuyenspecial@gmail.com">nguyenkhuyenspecial@gmail.com</a></p>
</div>`;

/* ===================== 2B. MẪU EMAIL CẢNH BÁO (GỬI CLB) ===================== */
var ADMIN_WARNING_SUBJECT = '[{{PROJECT_NAME}}] CẢNH BÁO thời gian giao - {{HO_TEN}}';

var ADMIN_WARNING_TEMPLATE = `
<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#000;max-width:700px;">
  <h2 style="color:#d93025;margin-bottom:8px;">CẢNH BÁO: ĐƠN CÓ THỜI GIAN/ĐỊA ĐIỂM GIAO KHÔNG PHÙ HỢP</h2>
  <p>Hệ thống phát hiện đơn đặt vé cần CLB kiểm tra và liên hệ lại với khách.</p>
  <p><b>Lý do cảnh báo:</b></p>
  <ul style="color:#d93025;">{{LY_DO}}</ul>
  <hr>
  <p><b>Thông tin đơn hàng:</b></p>
  <ul>
    <li><b>Họ và tên:</b> {{HO_TEN}}</li>
    <li><b>Số điện thoại:</b> {{SDT}}</li>
    <li><b>Email khách:</b> {{EMAIL}}</li>
    <li><b>Hình thức nhận:</b> {{HINH_THUC}}</li>
    <li><b>Địa chỉ/Lớp:</b> {{DIA_CHI}}</li>
    <li><b>Ngày giao:</b> {{NGAY_GIAO}}</li>
    <li><b>Giờ giao hàng:</b> {{GIO_GIAO}}</li>
    <li><b>Khung giờ giao hàng:</b> {{KHUNG_GIO}}</li>
    <li><b>Số lượng vé:</b> {{SO_LUONG}}</li>
    <li><b>Tổng tiền vé:</b> {{TIEN_VE}}</li>
    <li><b>Phí ship (tạm tính):</b> {{PHI_SHIP}}</li>
    <li><b>Tổng thanh toán (tạm tính):</b> {{TONG_TIEN}}</li>
    <li><b>Thanh toán:</b> {{THANH_TOAN}}</li>
  </ul>
  <p><i>Vui lòng kiểm tra Google Sheet và liên hệ khách để xác nhận/điều chỉnh thời gian giao nhận.</i></p>
</div>`;

/* ===================== 3. CÁC CỘT & TIÊU ĐỀ FORM ===================== */

// Tên các cột hệ thống (script tự thêm vào bên phải bảng nếu chưa có)
var OUT = {
  codes: 'Mã vé (hệ thống)',
  km: 'Khoảng cách (km)',
  ship: 'Phí ship',
  total: 'Tổng thanh toán',
  status: 'Trạng thái gửi mail',
  note: 'Ghi chú hệ thống'
};

/**
 * Quy tắc nhận diện cột của Google Form.
 *
 * - Tiêu đề cột được "gấp" (bỏ dấu, bỏ khoảng trắng lạ, chữ thường) rồi mới so khớp,
 *   nên pattern bên dưới viết KHÔNG DẤU, chữ thường. Nhờ vậy không bị lỗi do
 *   Unicode dựng sẵn/tổ hợp hay khoảng trắng đặc biệt trong tiêu đề.
 * - Các key được xử lý theo ĐÚNG THỨ TỰ trong mảng này. Cột đã gán cho key trước
 *   sẽ không bị key sau lấy lại (vd: "Địa chỉ email" thuộc formEmail, không bị nhầm
 *   thành "địa chỉ nhà" hay "email cá nhân").
 * - Với mỗi key, pattern đứng trước được ưu tiên hơn pattern đứng sau.
 */
var COLUMN_RULES = [
  { key: 'timestamp', label: 'Dấu thời gian',              required: false, patterns: [/dau thoi gian/, /timestamp/] },
  { key: 'formEmail', label: 'Địa chỉ email (Google Form)', required: false, patterns: [/^dia chi e-?mail/] },
  { key: 'email',     label: 'Email cá nhân',              required: false, patterns: [/e-?mail ca nhan/, /e-?mail/] },
  { key: 'name',      label: 'Họ và tên',                  required: true,  patterns: [/ho va ten/, /ho ten/, /ten (khach|nguoi nhan)/] },
  { key: 'phone',     label: 'Số điện thoại',              required: true,  patterns: [/dien thoai/, /\bsdt\b/, /phone/] },
  { key: 'qty',       label: 'Số lượng vé',                required: true,  patterns: [/so luong/] },
  { key: 'place',     label: 'Nhận ở nhà hay trường',      required: true,  patterns: [/nhan o nha hay/, /nha hay (tren )?truong/, /hinh thuc nhan/, /noi nhan/] },
  { key: 'className', label: 'Lớp của bạn',                required: false, patterns: [/^lop\b/] },
  { key: 'timeSlot',  label: 'Khung giờ giao hàng',        required: false, patterns: [/khung gio/] },
  { key: 'date',      label: 'Ngày giao hàng',             required: false, patterns: [/^ngay giao/, /^ngay nhan/] },
  { key: 'time',      label: 'Giờ giao hàng',              required: false, patterns: [/^gio giao/, /^gio nhan/] },
  { key: 'address',   label: 'Địa chỉ nhà',                required: false, patterns: [/^dia chi nha/, /^dia chi (nhan|giao)/, /^dia chi$/, /dia chi/] },
  { key: 'payment',   label: 'Phương thức thanh toán',     required: false, patterns: [/phuong thuc thanh toan/, /hinh thuc thanh toan/, /thanh toan/] }
];

var IN_PROGRESS = "ĐANG GỬI";

// Bỏ dấu tiếng Việt, bỏ ký tự vô hình, gộp khoảng trắng, chữ thường.
function fold_(s) {
  return String(s == null ? '' : s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

function columnLetter_(n) {
  var s = '';
  while (n > 0) {
    var m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// Trả về { idx: {key: chỉ số cột (từ 0) hoặc -1}, missing: [tên cột bắt buộc còn thiếu] }
function mapColumns_(headers) {
  var folded = headers.map(fold_);
  var reserved = {};
  Object.keys(OUT).forEach(function (k) { reserved[fold_(OUT[k])] = true; });

  var claimed = {};
  var idx = {};

  COLUMN_RULES.forEach(function (rule) {
    idx[rule.key] = -1;
    for (var p = 0; p < rule.patterns.length && idx[rule.key] < 0; p++) {
      for (var i = 0; i < folded.length; i++) {
        if (claimed[i] || !folded[i] || reserved[folded[i]]) continue;
        if (rule.patterns[p].test(folded[i])) {
          idx[rule.key] = i;
          claimed[i] = true;
          break;
        }
      }
    }
  });

  var missing = [];
  COLUMN_RULES.forEach(function (rule) {
    if (rule.required && idx[rule.key] < 0) missing.push(rule.label);
  });
  if (idx.email < 0 && idx.formEmail < 0) missing.push('Email khách');

  return { idx: idx, missing: missing };
}

function config_() {
  loadConfig_();
  // WEBHOOK_URL / WEBHOOK_SECRET chỉ bắt buộc khi cần cấp mã vé (xem fetchTicketCodes_).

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

  // 1) Kiểm tra nhận diện cột trước, chưa đụng vào sheet nếu còn thiếu
  var map = mapColumns_(headers);
  COLUMN_RULES.forEach(function (rule) {
    var i = map.idx[rule.key];
    Logger.log(rule.key + ' → ' + (i < 0 ? 'KHÔNG THẤY' : 'cột ' + columnLetter_(i + 1) + ' "' + String(headers[i]).slice(0, 60) + '"'));
  });
  if (map.missing.length) {
    throw new Error('Thiếu cột bắt buộc: ' + map.missing.join(', ') +
      '. Hãy chạy debugHeaders() để xem script đang đọc tiêu đề dòng 1 như thế nào.');
  }

  // 2) Thêm các cột kết quả nếu chưa có
  var outCols = [OUT.codes, OUT.km, OUT.ship, OUT.total, OUT.status, OUT.note];
  for (var s = 0; s < outCols.length; s++) {
    if (findCol_(headers, outCols[s]) < 0) {
      lastCol += 1;
      sheet.insertColumnAfter(lastCol - 1);
      sheet.getRange(1, lastCol).setValue(outCols[s]);
      headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    }
  }

  // 3) Giữ số điện thoại dạng chữ để không mất số 0 ở đầu.
  var phoneIdx = map.idx.phone;
  if (phoneIdx >= 0) {
    var bodyRows = Math.max(sheet.getMaxRows() - 1, 1);
    sheet.getRange(2, phoneIdx + 1, bodyRows, 1).setNumberFormat("@");
  }

  Logger.log("Đã tạo cột hệ thống thành công.");
}

// Chẩn đoán: in ra từng tiêu đề dòng 1 và cột đó được nhận diện là trường nào.
function debugHeaders() {
  var sheet = config_().sheet;
  var headers = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
  var map = mapColumns_(headers);
  var byIdx = {};
  Object.keys(map.idx).forEach(function (k) { if (map.idx[k] >= 0) byIdx[map.idx[k]] = k; });

  headers.forEach(function (h, i) {
    var raw = String(h == null ? '' : h);
    Logger.log(columnLetter_(i + 1) + ' | ' + (byIdx[i] || '-') + ' | "' + raw.slice(0, 60) + '"' +
      ' | NFC=' + (raw === raw.normalize('NFC')) + ' | folded="' + fold_(raw).slice(0, 60) + '"');
  });
  Logger.log(map.missing.length ? 'THIẾU: ' + map.missing.join(', ') : 'Đủ các cột bắt buộc.');
}

function processRow_(sheet, row, allowInProgress) {
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var values = sheet.getRange(row, 1, 1, lastCol).getValues()[0];

  var idx = mapColumns_(headers).idx;
  var out = {};
  Object.keys(OUT).forEach(function (k) {
    out[k] = findCol_(headers, OUT[k]);
  });

  if (out.status < 1) throw new Error('Chưa chạy hàm setup() nên thiếu các cột kết quả.');

  var get = function (k) {
    return idx[k] >= 0 ? values[idx[k]] : '';
  };
  var getStr = function (k) {
    return String(get(k) == null ? '' : get(k)).trim();
  };
  var setOut = function (k, v) {
    if (out[k] >= 1) sheet.getRange(row, out[k]).setValue(v);
  };

  // Đã xử lý rồi thì bỏ qua, tránh gửi mail trùng
  if (out.status >= 1 && String(values[out.status - 1]).trim() !== '') {
    var statusVal = String(values[out.status - 1]).trim();
    var shouldRetry = statusVal.indexOf("LỖI") === 0 || (allowInProgress && statusVal === IN_PROGRESS);
    if (!shouldRetry) return;
  }

  try {
    var name = getStr('name');
    var phone = getStr('phone');
    var address = getStr('address');
    var className = getStr('className');
    var place = getStr('place');
    var payment = getStr('payment');
    var dateVal = get('date');
    var timeVal = get('time');
    var timeSlotVal = get('timeSlot');

    var to = getStr('email') || getStr('formEmail');
    if (!/\S+@\S+\.\S+/.test(to)) throw new Error('Email khách không hợp lệ: "' + to + '"');

    // Số lượng vé (form cho mua nhiều vé)
    var qty = parseInt(String(get('qty')).replace(/[^\d]/g, ''), 10);
    if (!qty || qty < 1) qty = 1;

    var isCash = norm_(payment).indexOf(norm_(CONFIG.CASH_KEYWORD)) !== -1;
    var isSchool = norm_(place).indexOf(norm_(CONFIG.SCHOOL_KEYWORD)) !== -1;
    var isHome = !isSchool && norm_(place).indexOf(norm_(CONFIG.HOME_KEYWORD)) !== -1;

    // Bán vé OFFLINE: khách mua trực tiếp, đã thanh toán và nhận vé tại quầy.
    // Nhận biết: không nhập địa chỉ nhận hàng và không phải nhận tại trường.
    var isOffline = !isSchool && address === '';

    var dateStr = formatDate_(dateVal);
    var timeStr = formatTime_(timeVal);
    var timeSlotStr = formatTimeSlot_(timeSlotVal);
    var thoiGianGiao = buildReceiveTime_(dateStr, timeStr, timeSlotStr);

    var ticketTotal = qty * CONFIG.TICKET_PRICE;

    // ==========================================
    // ĐỊA CHỈ NHẬN & PHÍ SHIP
    // - Nhận tại trường: miễn phí ship (điểm giao là trường)
    // - Nhận tại nhà: tính khoảng cách + ship như cơ chế cũ
    // ==========================================
    var km = null, ship = 0, shipText, payableText, payableValue;
    var diaChiNhan;

    if (isOffline) {
      // Bán offline: khách đã thanh toán và nhận vé tại quầy => không có ship/địa chỉ/thanh toán khi nhận.
      ship = 0;
      shipText = '';
      payableValue = 0;
      payableText = '';
      diaChiNhan = '';
    } else if (isSchool) {
      ship = 0;
      shipText = 'Miễn phí (nhận tại trường)';
      payableValue = isCash ? ticketTotal : 0;
      payableText = isCash ? money_(ticketTotal) + ' (tiền vé)' : '0đ (bạn đã chuyển khoản)';
      diaChiNhan = 'Tại trường THPT Nguyễn Khuyến';
      if (className) diaChiNhan += ' - Lớp ' + className;
    } else {
      // Giao tận nhà: tính khoảng cách từ trường tới địa chỉ nhà
      var homeAddr = address || place;
      if (!homeAddr) throw new Error('Thiếu địa chỉ nhận hàng tại nhà.');
      diaChiNhan = homeAddr;

      km = getDistanceKm_(homeAddr);
      ship = shippingFee_(km);
      var kmText = km.toFixed(1).replace('.', ',') + ' km';

      if (ship === null) {
        // > 7km: giao Grab/Xanh SM
        shipText = 'Địa chỉ của bạn cách điểm giao khoảng ' + kmText +
          ' (xa hơn 7km) nên chúng mình sẽ giao vé qua <b>Grab / Xanh SM</b>. ' +
          'Phí tính theo giá thực tế tại thời điểm giao, chúng mình sẽ liên hệ với bạn để xác nhận.';
        payableValue = '';
        payableText = isCash
          ? money_(ticketTotal) + ' tiền vé + phí Grab/Xanh SM (thanh toán cho tài xế)'
          : 'Phí Grab/Xanh SM (thanh toán cho tài xế)';
      } else {
        shipText = ship === 0
          ? 'Miễn phí (khoảng cách ~' + kmText + ', dưới 3km)'
          : money_(ship) + ' (khoảng cách ~' + kmText + ')';
        if (isCash) {
          payableValue = ticketTotal + ship;
          payableText = money_(ticketTotal + ship) +
            ' <br><span style="font-size:0.9em;font-weight:normal;color:#333;">(Trong đó: Tiền vé ' +
            money_(ticketTotal) + (ship > 0 ? ' + Phí ship ' + money_(ship) : ', Miễn phí ship') + ')</span>';
        } else {
          payableValue = ship;
          payableText = ship === 0
            ? '0đ (bạn đã chuyển khoản tiền vé, miễn phí ship)'
            : money_(ship) + ' <br><span style="font-size:0.9em;font-weight:normal;color:#333;">(Bạn đã chuyển khoản tiền vé, chỉ thanh toán phí ship cho shipper)</span>';
        }
      }
    }

    var needCash = (payableValue === '' || Number(payableValue) > 0);

    // Ghi các cột tính toán trước (để CLB theo dõi cả khi bị cảnh báo)
    setOut('km', km === null ? '' : Math.round(km * 10) / 10);
    setOut('ship', isSchool ? 0 : (ship === null ? 'GRAB' : ship));
    setOut('total', payableValue);

    // ==========================================
    // KIỂM TRA CẢNH BÁO THỜI GIAN/ĐỊA ĐIỂM GIAO
    // ==========================================
    var warnings = isOffline ? [] : getDeliveryWarnings_(isHome, isSchool, dateVal, dateStr, timeVal, timeSlotVal);

    if (warnings.length > 0) {
      sendWarningEmail_(warnings, {
        name: name, phone: phone, email: to, place: place,
        diaChi: diaChiNhan, dateStr: dateStr, timeStr: timeStr,
        timeSlotStr: timeSlotStr, qty: qty, ticketTotal: ticketTotal,
        shipText: stripHtml_(String(shipText)), payableText: stripHtml_(String(payableText)),
        payment: payment
      });

      var reasonText = warnings.join(' | ');
      setOut('status', 'CẢNH BÁO (đã báo CLB) ' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm'));
      setOut('note', reasonText);

      if (!CONFIG.SEND_CONFIRM_ON_WARNING) {
        return; // Không gửi mail xác nhận cho khách khi có cảnh báo
      }
      // Nếu SEND_CONFIRM_ON_WARNING = true thì tiếp tục gửi mail xác nhận bên dưới
    }

    // ==========================================
    // LẤY MÃ VÉ TỪ WEBHOOK (web cấp mã, ghi về Sheet)
    // ==========================================
    var codes = readTicketCodes_(headers, values);
    if (codes.length === 0) {
      // Đánh dấu đang gửi trước khi gọi webhook để tránh cấp mã/gửi trùng nếu bị gián đoạn.
      setOut('status', IN_PROGRESS);
      SpreadsheetApp.flush();

      var tsVal = get('timestamp');
      var sourceKey = Object.prototype.toString.call(tsVal) === '[object Date]' && !isNaN(tsVal.getTime())
        ? tsVal.toISOString()
        : String(tsVal == null ? '' : tsVal).trim();
      if (!sourceKey) sourceKey = 'row-' + row;

      codes = fetchTicketCodes_(sourceKey, name, phone, to, qty, '');
      if (!codes.length) throw new Error('Webhook không trả mã vé.');

      setOut('codes', codes.join(', '));
      SpreadsheetApp.flush();
    }

    // ==========================================
    // GỬI MAIL XÁC NHẬN CHO KHÁCH
    // ==========================================
    var data = {
      '{{CLUB_NAME}}': escapeHtml_(CONFIG.CLUB_NAME),
      '{{PROJECT_NAME}}': escapeHtml_(CONFIG.PROJECT_NAME),
      '{{HO_TEN}}': escapeHtml_(name),
      '{{SDT}}': escapeHtml_(phone),
      '{{DIA_CHI}}': escapeHtml_(diaChiNhan),
      '{{THOI_GIAN}}': escapeHtml_(thoiGianGiao),
      '{{SO_LUONG}}': String(qty),
      '{{MA_VE}}': renderTicketCodes_(codes),
      '{{PHI_SHIP}}': String(shipText),     // có thể chứa HTML (Grab)
      '{{TONG_TIEN}}': String(payableText), // có thể chứa HTML (chi tiết)
      '{{CUNG_TIEN_MAT}}': needCash ? ' cùng tiền mặt' : ''
    };
    var fill = function (tpl) {
      Object.keys(data).forEach(function (key) { tpl = tpl.split(key).join(data[key]); });
      return tpl;
    };
    var template = isOffline ? EMAIL_TEMPLATE_OFFLINE : EMAIL_TEMPLATE;

    var logoBlob = Utilities.newBlob(Utilities.base64Decode(LOGO_BASE64), 'image/png', 'logo.png');

    MailApp.sendEmail({
      to: to,
      subject: plainText_(fill(EMAIL_SUBJECT)),
      htmlBody: fill(template),
      inlineImages: { logo: logoBlob },
      name: CONFIG.CLUB_NAME
    });

    setOut('status', 'Đã gửi ' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm'));
    if (warnings.length === 0) setOut('note', '');

  } catch (err) {
    setOut('status', 'LỖI: ' + err.message);
  }
}

/* ===================== 6. KIỂM TRA CẢNH BÁO & MAIL CẢNH BÁO ===================== */

function getDeliveryWarnings_(isHome, isSchool, dateVal, dateStr, timeVal, timeSlotVal) {
  var warnings = [];
  var dateObj = toDateObject_(dateVal, dateStr);
  var minsList = collectTimeMinutes_(timeVal, timeSlotVal); // các mốc giờ (phút trong ngày)
  var day = dateObj ? dateObj.getDay() : null; // 0=CN,1=T2,...,6=T7
  var isWeekend = (day === 0 || day === 6);
  var isMonToFri = (day >= 1 && day <= 5);

  // 1) Giờ giao lệch với giờ có thể giao (8h-20h)
  var OUT_START = 8 * 60;
  var OUT_END = 20 * 60;
  if (minsList.length > 0) {
    for (var i = 0; i < minsList.length; i++) {
      if (minsList[i] < OUT_START || minsList[i] > OUT_END) {
        warnings.push('Giờ giao (' + minutesToHHMM_(minsList[i]) + ') nằm ngoài khung giờ cho phép 08:00-20:00.');
        break;
      }
    }
  } else if (String(timeVal || '').trim() || String(timeSlotVal || '').trim()) {
    // Có nhập giờ nhưng không parse được hh:mm
    warnings.push('Không đọc được giờ giao để kiểm tra khung 08:00-20:00 (giá trị: "' + String(timeVal || timeSlotVal).trim() + '").');
  }

  // 2) Giao đến nhà riêng vào khoảng 12h-18h, từ T2-T6
  if (isHome && isMonToFri && minsList.length > 0) {
    var W_START = 12 * 60, W_END = 18 * 60;
    for (var i = 0; i < minsList.length; i++) {
      if (minsList[i] >= W_START && minsList[i] <= W_END) {
        warnings.push('Giao đến nhà riêng trong khoảng 12:00-18:00 từ Thứ 2 đến Thứ 6 (thời gian không thuận tiện).');
        break;
      }
    }
  }

  // 3) Giao đến trường vào cuối tuần (Trừ 8h-9h30 T7)
  if (isSchool && isWeekend && day !== null) {
    if (day === 0) {
      warnings.push('Giao đến trường vào Chủ nhật (cuối tuần, không nằm ngoại lệ cho phép).');
    } else if (day === 6) {
      var SAT_OK_START = 8 * 60, SAT_OK_END = 9 * 60 + 30;
      var inSatException = minsList.length > 0 && minsList.every(function (m) {
        return m >= SAT_OK_START && m <= SAT_OK_END;
      });
      if (!inSatException) {
        warnings.push('Giao đến trường vào Thứ 7 nhưng ngoài khung 08:00-09:30 được phép.');
      }
    }
  }

  return warnings;
}

function sendWarningEmail_(warnings, info) {
  var reasonsHtml = warnings.map(function (w) { return '<li>' + escapeHtml_(w) + '</li>'; }).join('');
  var data = {
    '{{PROJECT_NAME}}': escapeHtml_(CONFIG.PROJECT_NAME),
    '{{HO_TEN}}': escapeHtml_(info.name),
    '{{SDT}}': escapeHtml_(info.phone),
    '{{EMAIL}}': escapeHtml_(info.email),
    '{{HINH_THUC}}': escapeHtml_(info.place),
    '{{DIA_CHI}}': escapeHtml_(info.diaChi),
    '{{NGAY_GIAO}}': escapeHtml_(info.dateStr),
    '{{GIO_GIAO}}': escapeHtml_(info.timeStr),
    '{{KHUNG_GIO}}': escapeHtml_(info.timeSlotStr),
    '{{SO_LUONG}}': String(info.qty),
    '{{TIEN_VE}}': money_(info.ticketTotal),
    '{{PHI_SHIP}}': escapeHtml_(info.shipText),
    '{{TONG_TIEN}}': escapeHtml_(info.payableText),
    '{{THANH_TOAN}}': escapeHtml_(info.payment),
    '{{LY_DO}}': reasonsHtml
  };
  var fill = function (tpl) {
    Object.keys(data).forEach(function (key) { tpl = tpl.split(key).join(data[key]); });
    return tpl;
  };
  try {
    MailApp.sendEmail({
      to: CONFIG.ADMIN_EMAIL,
      subject: plainText_(fill(ADMIN_WARNING_SUBJECT)),
      htmlBody: fill(ADMIN_WARNING_TEMPLATE)
    });
  } catch (e) {
    // Nếu gửi mail cảnh báo lỗi, vẫn ném lỗi để ghi nhận ở trạng thái
    throw new Error('Không gửi được mail cảnh báo CLB: ' + e.message);
  }
}

/* ===================== 7. TÍNH KHOẢNG CÁCH & SHIP ===================== */

function getDistanceKm_(customerAddress) {
  if (CONFIG.ORIGIN.indexOf('GHI ĐỊA CHỈ') !== -1) {
    throw new Error('Chưa điền địa chỉ điểm giao (ORIGIN) trong CONFIG.');
  }

  var cleaned = customerAddress.replace(/^\s*(?:h|hẻm|k|kiệt|ngõ|ngách)\s*\d+(?:\/\d+)*\/(?=\d+\s)/i, '').trim();
  var candidates = [customerAddress];
  if (cleaned && cleaned !== customerAddress) candidates.push(cleaned);

  var lastKm = null;
  for (var i = 0; i < candidates.length; i++) {
    var km = null;
    try { km = routeKm_(candidates[i] + CONFIG.CITY_SUFFIX); } catch (e) { km = null; }
    if (km !== null) {
      lastKm = km;
      if (km <= CONFIG.MAX_PLAUSIBLE_KM) return km;
    }
  }

  if (lastKm !== null) {
    throw new Error('Khoảng cách bất thường (' + Math.round(lastKm) + ' km), có thể Google Maps tìm nhầm địa chỉ "' +
      customerAddress + '". Hãy sửa lại địa chỉ rồi chạy chayLaiMotDong.');
  }
  throw new Error('Google Maps không tìm thấy đường đi tới địa chỉ: "' + customerAddress + '"');
}

function routeKm_(destination) {
  var result = Maps.newDirectionFinder()
    .setOrigin(CONFIG.ORIGIN)
    .setDestination(destination)
    .setMode(Maps.DirectionFinder.Mode.DRIVING)
    .setLanguage('vi')
    .setRegion('vn')
    .getDirections();
  if (!result.routes || result.routes.length === 0) return null;
  return result.routes[0].legs[0].distance.value / 1000;
}

// Trả về số tiền ship (VND), hoặc null nếu > 7km (giao Grab/Xanh SM)
function shippingFee_(km) {
  var fee;
  if (km <= 3) {
    return 0;                                 // <= 3km: miễn phí
  } else if (km <= 4) {
    fee = 15000;                              // 3-4km
  } else if (km <= 5) {
    fee = 15000 + 10000 * (km - 4);           // 4-5km
  } else if (km <= 6) {
    fee = 25000 + 8000 * (km - 5);            // 5-6km
  } else if (km <= 7) {
    fee = 38000 + 6000 * (km - 6);            // 6-7km
  } else {
    return null;                              // > 7km: Grab/Xanh SM
  }
  return Math.round(fee / 1000) * 1000;       // làm tròn đến nghìn đồng
}

/* ===================== 8. HÀM PHỤ (CỘT, ĐỊNH DẠNG, NGÀY/GIỜ) ===================== */

function findCol_(headers, name) {
  var target = fold_(name);
  for (var i = 0; i < headers.length; i++) {
    if (headers[i] && fold_(headers[i]) === target) return i + 1;
  }
  return -1;
}

function norm_(s) {
  return String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}

function money_(n) {
  return String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + 'đ';
}

function escapeHtml_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Tiêu đề email là văn bản thuần: đổi ngược các entity do escapeHtml_ tạo ra.
function plainText_(s) {
  return String(s == null ? '' : s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

function stripHtml_(s) {
  return String(s == null ? '' : s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

// Đọc mã vé đã có trong cột "Mã vé (hệ thống)" để tránh gọi webhook lại khi chạy lại.
function readTicketCodes_(headers, values) {
  var col = findCol_(headers, OUT.codes);
  if (col < 1) return [];
  return String(values[col - 1] == null ? '' : values[col - 1])
    .split(/[,;\n]+/)
    .map(function (s) { return s.trim(); })
    .filter(function (s) { return s; });
}

// Gọi webhook để web cấp mã vé (idempotent theo sourceKey: chạy lại vẫn trả mã cũ).
function fetchTicketCodes_(sourceKey, name, phone, email, qty, note) {
  loadConfig_();
  if (!WEBHOOK_URL) throw new Error('Chưa cấu hình WEBHOOK_URL trong Thuộc tính tập lệnh.');
  if (!WEBHOOK_SECRET) throw new Error('Chưa cấu hình WEBHOOK_SECRET trong Thuộc tính tập lệnh.');

  var response = UrlFetchApp.fetch(WEBHOOK_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-sheets-secret': WEBHOOK_SECRET },
    payload: JSON.stringify({
      rows: [{
        sourceKey: sourceKey,
        guestName: name,
        phone: phone,
        email: email,
        quantity: qty,
        note: note
      }]
    }),
    muteHttpExceptions: true
  });

  var code = response.getResponseCode();
  var body = response.getContentText();
  var data;
  try { data = JSON.parse(body); } catch (e) { data = { error: body }; }

  if (code < 200 || code >= 300) {
    throw new Error('Webhook ' + code + ' ' + (data && data.error ? data.error : ''));
  }

  var codes = [];
  if (data.results && data.results.length) {
    codes = data.results[0].codes || [];
  } else if (data.codes && data.codes.length) {
    codes = data.codes;
  } else if (data.groups && data.groups.length) {
    data.groups.forEach(function (g) { if (g.codes) codes = codes.concat(g.codes); });
  }
  return codes;
}

// Hiển thị từng mã vé thành nhãn nhỏ trong email.
function renderTicketCodes_(codes) {
  if (!codes || !codes.length) return '';
  return codes.map(function (c) {
    return '<span style="display:inline-block;margin:2px 4px 2px 0;padding:2px 8px;' +
      'border:1px solid #ccc;border-radius:4px;font-family:monospace;font-weight:bold;">' +
      escapeHtml_(c) + '</span>';
  }).join('');
}

function toDateObject_(val, dateStr) {
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) return val;
  var s = String(dateStr || val || '').trim();
  // dd/MM/yyyy hoặc d/M/yyyy
  var m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (m) {
    var y = parseInt(m[3], 10);
    if (y < 100) y += 2000;
    return new Date(y, parseInt(m[2], 10) - 1, parseInt(m[1], 10));
  }
  return null;
}

function formatDate_(val) {
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy');
  }
  return String(val == null ? '' : val).trim();
}

function formatTime_(val) {
  if (val === '' || val == null) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh', 'HH:mm');
  }
  var s = String(val).trim();
  var m = s.match(/(\d{1,2}):(\d{2})/);
  if (m) return ('0' + m[1]).slice(-2) + ':' + m[2];
  return s;
}

function formatTimeSlot_(val) {
  if (val === '' || val == null) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh', 'HH:mm');
  }
  return String(val).trim();
}

function extractMinutes_(s) {
  var str = String(s == null ? '' : s);
  var re = /(\d{1,2}):(\d{2})/g;
  var out = [];
  var m;
  while ((m = re.exec(str)) !== null) {
    out.push(parseInt(m[1], 10) * 60 + parseInt(m[2], 10));
  }
  return out;
}

function collectTimeMinutes_(timeVal, timeSlotVal) {
  // Kết hợp cả "Giờ giao hàng" và "Khung giờ giao hàng" (theo yêu cầu)
  var mins = [];
  mins = mins.concat(extractMinutes_(formatTime_(timeVal)));
  mins = mins.concat(extractMinutes_(formatTimeSlot_(timeSlotVal)));
  // loại trùng
  var seen = {};
  return mins.filter(function (m) { if (seen[m]) return false; seen[m] = true; return true; });
}

function minutesToHHMM_(mins) {
  var h = Math.floor(mins / 60);
  var m = mins % 60;
  return ('0' + h).slice(-2) + ':' + ('0' + m).slice(-2);
}

function buildReceiveTime_(dateStr, timeStr, timeSlotStr) {
  var parts = [];
  if (timeStr && timeSlotStr && timeStr !== timeSlotStr) {
    parts.push(timeStr + ' (' + timeSlotStr + ')');
  } else if (timeStr) {
    parts.push(timeStr);
  } else if (timeSlotStr) {
    parts.push(timeSlotStr);
  }
  if (dateStr) parts.push(dateStr);
  return parts.length ? parts.join(', ') : 'Chưa xác định';
}

// Chạy lại thủ công cho 1 dòng (sửa ROW rồi bấm Run)
function chayLaiMotDong() {
  var ROW = 2;
  var sheet = config_().sheet;
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var statusCol = findCol_(headers, OUT.status);
  if (statusCol >= 1) sheet.getRange(ROW, statusCol).clearContent();
  processRow_(sheet, ROW);
}

/* ===================== 9. MENU & TRIGGERS ===================== */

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
    .addItem("Chạy lại dòng 2", "chayLaiMotDong")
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

/* ===================== 10. WEB APP: NHẬN VÉ BÁN OFFLINE TỪ WEB =====================
 *
 * Web gọi endpoint này khi staff tạo vé trực tiếp trên trang quản trị. Script sẽ:
 *   1. Ghi một dòng vào Sheet (địa chỉ để trống => được nhận diện là bán offline).
 *   2. Ghi mã vé do web cấp vào cột "Mã vé (hệ thống)".
 *   3. Gửi email xác nhận theo mẫu offline (không có ship/địa chỉ/thanh toán).
 *
 * Cách triển khai: Triển khai → Triển khai mới → Loại "Ứng dụng web",
 * "Thực thi dưới dạng: Tôi", "Ai có quyền truy cập: Mọi người".
 * Sau đó dán URL /exec vào trang Quản trị → Kết nối.
 */

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// So sánh chuỗi theo thời gian hằng định để tránh lộ thông tin qua thời gian phản hồi.
function secureEqual_(a, b) {
  a = String(a == null ? '' : a);
  b = String(b == null ? '' : b);
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function doGet() {
  return jsonOut_({ ok: true, service: 'reindeering-sheets', offline: true });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return jsonOut_({ ok: false, error: 'Hệ thống đang bận, vui lòng thử lại.' });
  }

  var result = { ok: false };
  try {
    loadConfig_();
    var body = {};
    try {
      body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    } catch (parseError) {
      body = {};
    }

    if (!WEBHOOK_SECRET || !secureEqual_(body.secret, WEBHOOK_SECRET)) {
      return jsonOut_({ ok: false, error: 'Sai mã bí mật.' });
    }

    var name = String(body.name == null ? '' : body.name).trim();
    var phone = String(body.phone == null ? '' : body.phone).trim();
    var email = String(body.email == null ? '' : body.email).trim();
    var qty = parseInt(String(body.qty == null ? '1' : body.qty).replace(/[^\d]/g, ''), 10);
    if (!qty || qty < 1) qty = 1;

    var codes = [];
    if (Object.prototype.toString.call(body.codes) === '[object Array]') {
      codes = body.codes.map(function (c) { return String(c == null ? '' : c).trim(); })
        .filter(function (c) { return c; });
    }

    if (!name) return jsonOut_({ ok: false, error: 'Thiếu tên khách.' });
    if (!/\S+@\S+\.\S+/.test(email)) return jsonOut_({ ok: false, error: 'Email không hợp lệ.' });

    var cfg = config_();
    var sheet = cfg.sheet;
    var lastCol = Math.max(sheet.getLastColumn(), 1);
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var idx = mapColumns_(headers).idx;
    var codesCol = findCol_(headers, OUT.codes);
    var statusCol = findCol_(headers, OUT.status);

    // Chống tạo trùng nếu web gọi lại cùng một đơn.
    if (codes.length && codesCol > 0 && sheet.getLastRow() > 1) {
      var existing = sheet.getRange(2, codesCol, sheet.getLastRow() - 1, 1).getValues();
      for (var r = 0; r < existing.length; r++) {
        var cell = String(existing[r][0] == null ? '' : existing[r][0]);
        var allFound = codes.every(function (c) { return cell.indexOf(c) !== -1; });
        if (allFound) {
          var existingStatus = statusCol > 0
            ? String(sheet.getRange(r + 2, statusCol).getValue() || '')
            : '';
          if (existingStatus.indexOf('LỖI') !== 0) {
            return jsonOut_({ ok: true, duplicate: true, row: r + 2, codes: codes, status: existingStatus });
          }
          // Dòng cũ bị lỗi: chạy lại để gửi mail.
          processRow_(sheet, r + 2, true);
          return jsonOut_({
            ok: true,
            retried: true,
            row: r + 2,
            codes: codes,
            status: statusCol > 0 ? String(sheet.getRange(r + 2, statusCol).getValue() || '') : ''
          });
        }
      }
    }

    var row = sheet.getLastRow() + 1;
    var record = [];
    for (var i = 0; i < lastCol; i++) record.push('');
    var set = function (key, value) {
      if (idx[key] >= 0) record[idx[key]] = value;
    };
    set('timestamp', new Date());
    set('name', name);
    set('phone', phone);
    set('email', email);
    set('qty', qty);
    set('place', 'Mua trực tiếp');
    set('className', '');
    // Cố ý để trống địa chỉ => processRow_ nhận diện là bán offline.

    sheet.getRange(row, 1, 1, lastCol).setValues([record]);
    if (codesCol > 0 && codes.length) sheet.getRange(row, codesCol).setValue(codes.join(', '));
    SpreadsheetApp.flush();

    processRow_(sheet, row);

    var status = statusCol > 0 ? String(sheet.getRange(row, statusCol).getValue() || '') : '';
    if (status.indexOf('LỖI') === 0) {
      result = { ok: false, row: row, codes: codes, status: status, error: status };
    } else {
      result = { ok: true, row: row, codes: codes, status: status };
    }
  } catch (err) {
    result = { ok: false, error: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }

  return jsonOut_(result);
}