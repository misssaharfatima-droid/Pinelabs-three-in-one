/* Document templates — English, Urdu (RTL) and letterhead designs. */
import type { DocState } from "./types";
import { blankDoc } from "./store";

export interface DocTemplate {
  id: string;
  name: string;
  desc: string;
  badge: "EN" | "UR" | "★";
  build: () => DocState;
  preview: string; // first line sample
}

const PINE_LOGO = "/brand/pinehills-logo.png";

function withHtml(html: string, patch?: Partial<DocState["settings"]>): DocState {
  const d = blankDoc();
  d.html = html;
  Object.assign(d.settings, patch ?? {});
  return d;
}

export function blankTemplate(): DocState {
  return blankDoc();
}

/* ── English templates ── */
function letterhead(): DocState {
  return withHtml(
    `<div style="display:flex;align-items:center;gap:14px;border-bottom:3px solid #0E7A54;padding-bottom:14px;">
<img src="${PINE_LOGO}" alt="Pine Hills logo" width="74" height="72" style="width:74px;height:auto;">
<div style="flex:1;">
<div style="font-size:26px;font-weight:800;color:#0A5C40;letter-spacing:0.5px;">PINE HILLS INAHS ABBOTTABAD</div>
<div style="font-size:12px;color:#4c5a51;">Institute of Allied Health Sciences • Abbottabad, Khyber Pakhtunkhwa</div>
<div style="font-size:12px;color:#4c5a51;">Phone: 000-0000000 &nbsp;•&nbsp; Email: info@pinehills.edu.pk &nbsp;•&nbsp; Web: pinehills.edu.pk</div>
</div>
</div>
<p style="margin-top:22px;"></p>
<p><strong>Ref No:</strong> PH/2026/______ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
<p style="margin-top:14px;"><strong>To:</strong> ______________________________<br><strong>Subject:</strong> ______________________________________</p>
<p style="margin-top:14px;">Dear Sir/Madam,</p>
<p style="min-height:120px;">Write the body of your letter here. This letterhead keeps your institution's identity on every official document.</p>
<p style="margin-top:26px;">Yours sincerely,</p>
<div style="border-top:1px solid #333;display:inline-block;padding-top:4px;margin-top:26px;min-width:220px;">Name &amp; Designation</div>
<p style="margin-top:10px;font-size:11px;color:#7c8a80;">Pine Hills INAHS Abbottabad — powered by Pinelabs</p>`,
    { showHeader: false, footerText: "Pine Hills INAHS Abbottabad", showFooter: true, showPageNumbers: true },
  );
}

function businessLetter(): DocState {
  return withHtml(
    `<p style="text-align:right;">Your Name<br>Your Address<br>${new Date().toLocaleDateString()}</p>
<p><br></p>
<p>Recipient Name<br>Company<br>Address</p>
<p><br></p>
<p><strong>Subject: </strong>Letter purpose</p>
<p><br></p>
<p>Dear Recipient,</p>
<p>Open with the purpose of your letter in the first paragraph. Keep the tone professional and direct.</p>
<p>Use the middle paragraphs for details, explanations or requests. One idea per paragraph works best.</p>
<p>Close with the action you expect and a courteous sign-off.</p>
<p><br></p>
<p>Yours sincerely,</p>
<p><strong>Your Name</strong><br>Designation</p>`,
  );
}

function resume(): DocState {
  return withHtml(
    `<h1 style="text-align:center;margin-bottom:2px;">YOUR FULL NAME</h1>
<p style="text-align:center;color:#4c5a51;margin-bottom:14px;">City, Country • +92 3XX XXXXXXX • your.email@example.com</p>
<hr>
<h2>Professional Summary</h2>
<p>Two or three lines summarizing your experience, key skills and what you are looking for.</p>
<h2>Education</h2>
<table style="width:100%;">
<tr><th style="width:28%;">Degree</th><th style="width:42%;">Institution</th><th style="width:30%;">Year / Grade</th></tr>
<tr><td>BS / Master program</td><td>University name</td><td>20XX – 20XX</td></tr>
<tr><td>Intermediate</td><td>College name</td><td>20XX – 20XX</td></tr>
</table>
<h2>Experience</h2>
<p><strong>Job Title</strong> — Company Name <em>(20XX – Present)</em></p>
<ul>
<li>Responsibility or achievement one.</li>
<li>Responsibility or achievement two.</li>
</ul>
<h2>Skills</h2>
<p>MS Word • MS Excel • Urdu &amp; English typing • Communication • Teamwork</p>
<h2>Languages</h2>
<p>Urdu — native &nbsp;•&nbsp; English — fluent &nbsp;•&nbsp; Pashto — conversational</p>`,
  );
}

function invoiceDoc(): DocState {
  return withHtml(
    `<h1 style="text-align:center;">INVOICE</h1>
<p style="text-align:right;">Invoice #: 001 &nbsp;&nbsp; Date: ${new Date().toLocaleDateString()}</p>
<table style="width:100%;">
<tr><th style="width:50%;">From</th><th style="width:50%;">Bill To</th></tr>
<tr><td>Your business name<br>Address<br>Phone • Email</td><td>Customer name<br>Address<br>Phone</td></tr>
</table>
<p><br></p>
<table style="width:100%;">
<tr><th>Description</th><th style="width:12%;">Qty</th><th style="width:19%;">Rate</th><th style="width:19%;">Amount</th></tr>
<tr><td><br></td><td></td><td></td><td></td></tr>
<tr><td><br></td><td></td><td></td><td></td></tr>
<tr><td><br></td><td></td><td></td><td></td></tr>
<tr><td colspan="3" style="text-align:right;"><strong>Total</strong></td><td><strong>Rs. 0.00</strong></td></tr>
</table>
<p style="color:#4c5a51;"><strong>Payment terms:</strong> Due within 7 days. &nbsp; <strong>Notes:</strong> Thank you for your business.</p>`,
  );
}

function minutes(): DocState {
  return withHtml(
    `<h1 style="text-align:center;">Meeting Minutes</h1>
<p><strong>Organization:</strong> ____________ &nbsp;&nbsp; <strong>Date:</strong> ${new Date().toLocaleDateString()} &nbsp;&nbsp; <strong>Time:</strong> ____ &nbsp;&nbsp; <strong>Venue:</strong> ____</p>
<h2>Attendees</h2>
<ul><li>Name — Designation</li><li>Name — Designation</li></ul>
<h2>Agenda</h2>
<ol><li>Item one</li><li>Item two</li><li>Item three</li></ol>
<h2>Discussion &amp; Decisions</h2>
<p>Summarize each agenda item, the discussion and the decision taken.</p>
<h2>Action Items</h2>
<table><tr><th>Action</th><th>Responsible</th><th>Deadline</th></tr><tr><td>Task</td><td>Name</td><td>Date</td></tr></table>
<p><br></p>
<p>Minutes prepared by: ____________ &nbsp;&nbsp;&nbsp; Approved by: ____________</p>`,
  );
}

function notice(): DocState {
  return withHtml(
    `<div style="border:2px solid #0E7A54;border-radius:10px;padding:18px 22px;">
<h1 style="text-align:center;margin:0 0 4px;">OFFICIAL NOTICE</h1>
<p style="text-align:center;color:#4c5a51;margin:0 0 12px;">Notice No: ____ &nbsp;|&nbsp; Date: ${new Date().toLocaleDateString()}</p>
<hr>
<p><strong>To:</strong> All Students / Staff</p>
<p><strong>Subject:</strong> __________________________________</p>
<p>This is to inform all concerned that ______________________________ ________________ ________________.</p>
<p>All are requested to ______________________________________. For further information contact the office.</p>
<p style="margin-top:26px;">Management<br>Signature &amp; Stamp</p>
</div>`,
  );
}

/* ── Urdu templates (RTL) ── */
const U = (t: string) => `<span dir="rtl" style="font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;line-height:2.1;">${t}</span>`;

function urduApplication(): DocState {
  return withHtml(
    `<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:20px;line-height:2.2;">بسم اللہ الرحمٰن الرحیم</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;margin-top:14px;">بخوبی</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">سرکار والد صاحب / والده مجترم<br>سلام علیکم! &nbsp;دعا ہے کہ آپ خیریت اور عافیت سے زندگی گزار رہے ہوں گے۔ امی جان کو بھی میرا سلام کہیے گا۔</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;margin-top:10px;">میں یہاں اللہ کے فضل سے ٹھیک ہوں اور اپنی پڑھائی پر پوری توجہ لگائے ہوئے ہوں۔</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">آپ کا دعا گو</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">&nbsp;______________________</p>
<hr>
<h3 dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;">درخواست فارمٹ (Application)</h3>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">بہ طورِ احترام،<br>سرکار!<br>میں (${U("اپنا نام")})، (${U("عہدہ / کلاس")}) ہوں۔ آپ سے گزارش ہے کہ (${U("گزارش کی تفصیل یہاں لکھیں")})۔ میں آپ کا بہت ممنون رہوں گا۔</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">آپ کا وفادار،<br>نام: ____________________<br>تاریخ: ${new Date().toLocaleDateString()}</p>`,
    { defaultDir: "rtl", defaultFont: "'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', serif", defaultFontSize: 18, lineSpacing: 1.9 },
  );
}

function urduLetter(): DocState {
  return withHtml(
    `<h1 dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;">خط و مراسلت</h1>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">تاریخ: ${new Date().toLocaleDateString()}</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">محترم __________________ صاحب<br>السلام علیکم!</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">امید ہے کہ آپ بخیریت ہوں گے۔ آپ کا خط ملا، پڑھ کر بہت خوشی ہوئی۔</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;min-height:110px;">(اپنا مضمون یہاں لکھیں — نستعلیق فونٹ میں خوبصورت لکھائی کے لیے ٹول بار سے فونٹ اور سائز تبدیل کر سکتے ہیں۔)</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">خدا حافظ،<br>______________________</p>`,
    { defaultDir: "rtl", defaultFont: "'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', serif", defaultFontSize: 18, lineSpacing: 1.9 },
  );
}

function urduNotice(): DocState {
  return withHtml(
    `<div dir="rtl" style="border:2px solid #0E7A54;border-radius:10px;padding:18px 22px;">
<h1 style="text-align:center;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;margin:0;">اعلان / نوٹس</h1>
<p style="text-align:center;color:#4c5a51;margin:0 0 12px;">نمبر شمار: ____ | تاریخ: ${new Date().toLocaleDateString()}</p>
<hr>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">تمام طلبہ و اساتذہ کو مطلع کیا جاتا ہے کہ ______________________________ ________________۔</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">سب سے گزارش ہے کہ ______________________۔ مزید معلومات کے لیے دفتر سے رابطہ کریں۔</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:17px;line-height:2.1;">انتظامیہ<br>دستخط و مہر</p>
</div>`,
    { defaultDir: "rtl", defaultFont: "'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', serif", defaultFontSize: 18, lineSpacing: 1.9 },
  );
}

function urduEssay(): DocState {
  return withHtml(
    `<h1 dir="rtl" style="text-align:center;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;">عنوانِ مضمون</h1>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:18px;line-height:2.2;">تمہید: یہاں مضمون کا آغاز لکھیں۔ نستعلیق فونٹس میں اردو لکھائی خودکار طور پر خوبصورت انداز میں پیش ہوتی ہے۔</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:18px;line-height:2.2;min-height:150px;">مرکزی مضمون: اپنے خیالات تفصیل سے یہاں قلم بند کریں۔</p>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:18px;line-height:2.2;">نتیجہ: ______</p>`,
    { defaultDir: "rtl", defaultFont: "'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', serif", defaultFontSize: 18, lineSpacing: 2.0 },
  );
}

function urduInvoice(): DocState {
  return withHtml(
    `<h1 dir="rtl" style="text-align:center;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;">بل وصولی (Invoice)</h1>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:16px;line-height:2.1;">بل نمبر: 001 &nbsp;&nbsp; تاریخ: ${new Date().toLocaleDateString()}</p>
<table style="width:100%;">
<tr><th>تفصیل</th><th style="width:14%;">تعداد</th><th style="width:20%;">نرخ</th><th style="width:20%;">رقم</th></tr>
<tr><td dir="rtl" style="font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;">مثال: قلم</td><td>2</td><td>50</td><td>100</td></tr>
<tr><td><br></td><td></td><td></td><td></td></tr>
<tr><td colspan="3" style="text-align:right;"><strong>کل رقم</strong></td><td><strong>Rs. 0.00</strong></td></tr>
</table>
<p dir="rtl" style="text-align:right;font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:16px;line-height:2.1;">ادائیگی کی شرائط: ۷ دن کے اندر۔ شکریہ!</p>`,
    { defaultDir: "rtl", defaultFont: "'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', serif", defaultFontSize: 16, lineSpacing: 2.0 },
  );
}

function sampleTour(): DocState {
  return withHtml(
    `<h1>Welcome to Pinelabs 👋</h1>
<p>This sample document shows off the essentials. Try editing anything — your changes <strong>save automatically</strong>.</p>
<h2>Quick things to try</h2>
<ul>
<li>Use the <strong>Urdu ⇄ English</strong> button in the toolbar to switch typing direction, then type with the <strong>Urdu phonetic keyboard</strong> (press <em>a</em> for <em>ا</em>, <em>sh</em> for <em>ش</em>).</li>
<li>Pick a Nastaliq font from the font menu — Jameel Noori Nastaleeq, Noto Nastaliq Urdu and Mehr Nastaliq are bundled.</li>
<li>Open <strong>Find &amp; Replace</strong> with Ctrl + F.</li>
<li>Insert tables, images, page breaks and headers/footers from the Insert menu.</li>
<li>Export this document as <strong>DOCX, PDF, HTML, RTF or TXT</strong> — layout, RTL text and fonts are preserved.</li>
</ul>
<h2>Urdu sample — اردو نمونہ</h2>
<p dir="rtl" style="font-family:'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif;font-size:19px;line-height:2.1;">پائن لیبز ایک تین الدرہ آفس سوٹ ہے: لفظ پروسیسر، اسپریڈشیٹ اور ورڈپریس انتظام — سب ایک جگہ۔ نستعلیق اردو لکھنے کے لیے ٹول بار میں "اردو" کا بٹن دبائیں۔</p>
<table>
<tr><th>Feature</th><th>Status</th></tr>
<tr><td>Urdu Nastaliq fonts</td><td>Bundled ✓</td></tr>
<tr><td>DOCX / PDF export</td><td>Ready ✓</td></tr>
<tr><td>Autosave</td><td>Always on ✓</td></tr>
</table>`,
  );
}

export const DOC_TEMPLATES: DocTemplate[] = [
  { id: "blank", name: "Blank Document", desc: "Start from a clean A4 page.", badge: "EN", preview: "Aa", build: blankTemplate },
  { id: "letterhead", name: "Pine Hills Letterhead", desc: "Official letterhead with the Pine Hills INAHS Abbottabad logo.", badge: "★", preview: "Official letter", build: letterhead },
  { id: "letter", name: "Business Letter", desc: "Classic formal letter structure.", badge: "EN", preview: "Dear Sir/Madam", build: businessLetter },
  { id: "resume", name: "Resume / CV", desc: "Clean CV with education & experience tables.", badge: "EN", preview: "CURRICULUM VITAE", build: resume },
  { id: "invoice", name: "Invoice (EN)", desc: "Billing table with totals.", badge: "EN", preview: "INVOICE #001", build: invoiceDoc },
  { id: "minutes", name: "Meeting Minutes", desc: "Agenda, decisions and action items.", badge: "EN", preview: "Meeting Minutes", build: minutes },
  { id: "notice", name: "Notice / Circular", desc: "Framed official announcement.", badge: "EN", preview: "OFFICIAL NOTICE", build: notice },
  { id: "urdu-app", name: "اردو درخواست و خط", desc: "Ready Urdu application/letter format with Nastaliq fonts.", badge: "UR", preview: "درخواست", build: urduApplication },
  { id: "urdu-letter", name: "اردو خط", desc: "Personal Urdu letter template.", badge: "UR", preview: "خط", build: urduLetter },
  { id: "urdu-notice", name: "اردو اعلان", desc: "Urdu official notice, framed.", badge: "UR", preview: "اعلان", build: urduNotice },
  { id: "urdu-essay", name: "اردو مضمون", desc: "Essay layout: تمہید، مرکزی مضمون، نتیجہ.", badge: "UR", preview: "مضمون", build: urduEssay },
  { id: "urdu-invoice", name: "اردو بل", desc: "Urdu invoice with totals table.", badge: "UR", preview: "بل", build: urduInvoice },
  { id: "tour", name: "Welcome Tour", desc: "Interactive sample that teaches the editor.", badge: "★", preview: "Welcome!", build: sampleTour },
];

export function buildDocTemplate(id: string): DocState {
  const t = DOC_TEMPLATES.find((x) => x.id === id);
  return t ? t.build() : blankTemplate();
}
