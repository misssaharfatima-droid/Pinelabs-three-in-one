/* Professional sheet templates with live formulas & styling. */
import type { Cell, CellStyle, SheetData, Workbook } from "../types";
import { emptySheet } from "../store";
import { cellKey, colName } from "./util";
import { uid } from "../db";

function styleIdx(sheet: SheetData, patch: Partial<CellStyle>): number {
  const key = JSON.stringify(patch);
  const idx = sheet.styles.findIndex((s) => JSON.stringify(s) === key);
  if (idx >= 0) return idx;
  sheet.styles.push(patch);
  return sheet.styles.length - 1;
}

const HDR: Partial<CellStyle> = { b: true, color: "#FFFFFF", bg: "#0E7A54", align: "center", valign: "middle", wrap: true, border: { t: "1px solid #0A5C40", r: "1px solid #0A5C40", b: "1px solid #0A5C40", l: "1px solid #0A5C40" } };
const SUBHDR: Partial<CellStyle> = { b: true, bg: "#E3F3EB", align: "center", valign: "middle", border: { t: "1px solid #B9C8BF", r: "1px solid #B9C8BF", b: "1px solid #B9C8BF", l: "1px solid #B9C8BF" } };
const CELLB: Partial<CellStyle> = { border: { t: "1px solid #D7E2DA", r: "1px solid #D7E2DA", b: "1px solid #D7E2DA", l: "1px solid #D7E2DA" }, valign: "middle" };
const CELL_BC: Partial<CellStyle> = { ...CELLB, align: "center" };
const TOTAL: Partial<CellStyle> = { b: true, bg: "#FDF3D8", border: { t: "2px solid #D99E1F", r: "1px solid #D99E1F", b: "2px solid #D99E1F", l: "1px solid #D99E1F" }, align: "center", valign: "middle" };
const TITLE: Partial<CellStyle> = { b: true, fontSize: 18, align: "center", valign: "middle" };
const MONEY: Partial<CellStyle> = { ...CELLB, numFmt: "#,##0.00", align: "right" };
const MONEY_T: Partial<CellStyle> = { ...TOTAL, numFmt: "#,##0.00", align: "right" };

function putCell(sheet: SheetData, r: number, c: number, v: string | number, sid?: number | Partial<CellStyle>) {
  const key = cellKey(r, c);
  const cell: Cell = { v };
  if (sid !== undefined) {
    const idx = typeof sid === "number" ? sid : styleIdx(sheet, sid);
    if (idx >= 0) cell.s = idx;
  }
  sheet.cells[key] = cell;
}

function finish(sheet: SheetData, title: string, cols: number, widths: number[], frozenRows = 1, extraMerges: string[] = []) {
  sheet.cols = Math.max(sheet.cols, cols);
  sheet.rows = Math.max(sheet.rows, 40);
  sheet.merges.push(`A1:${colName(cols - 1)}1`);
  putCell(sheet, 0, 0, title);
  sheet.cells[cellKey(0, 0)].s = styleIdx(sheet, TITLE);
  sheet.rowH[0] = 34;
  widths.forEach((w, i) => { if (w) sheet.colW[i] = w; });
  sheet.frozen = { r: frozenRows, c: 0 };
  for (const m of extraMerges) sheet.merges.push(m);
  return sheet;
}

const SAMPLE_NAMES = [
  "Ahmed Raza", "Fatima Noor", "Bilal Ahmad", "Ayesha Khan", "Usman Tariq",
  "Hira Shahid", "Ali Hassan", "Zainab Malik", "Hamza Iqbal", "Maryam Bibi",
];

export function attendanceSheet(): Workbook {
  const s = emptySheet("Attendance");
  const cols = 37; // name + 31 days + P + A + L + %
  const hIdx = styleIdx(s, HDR);
  putCell(s, 1, 0, "Student Name", hIdx);
  for (let d = 1; d <= 31; d++) putCell(s, 1, d, d, hIdx);
  putCell(s, 1, 32, "Present", hIdx);
  putCell(s, 1, 33, "Absent", hIdx);
  putCell(s, 1, 34, "Leave", hIdx);
  putCell(s, 1, 35, "Attendance %", hIdx);
  putCell(s, 1, 36, "Remarks", hIdx);
  s.rowH[1] = 30;
  for (let i = 0; i < SAMPLE_NAMES.length; i++) {
    const r = i + 2;
    putCell(s, r, 0, SAMPLE_NAMES[i], styleIdx(s, { ...CELLB, b: true }));
    for (let d = 1; d <= 31; d++) putCell(s, r, d, "P", CELL_BC);
    putCell(s, r, 32, `=COUNTIF(B${r + 1}:AF${r + 1},"P")`, CELL_BC);
    putCell(s, r, 33, `=COUNTIF(B${r + 1}:AF${r + 1},"A")`, CELL_BC);
    putCell(s, r, 34, `=COUNTIF(B${r + 1}:AF${r + 1},"L")`, CELL_BC);
    putCell(s, r, 35, `=AG${r + 1}/31*100`, styleIdx(s, { ...CELL_BC, numFmt: "0.0" }));
    putCell(s, r, 36, "", CELLB);
  }
  finish(s, "Monthly Attendance Register", cols, [170, ...Array(31).fill(30), 62, 62, 62, 92, 110], 2);
  s.condFmt.push(
    { id: uid(), range: "B3:AF14", op: "=", value: "A", bg: "#FEE4E2", color: "#B42318", bold: true, enabled: true },
    { id: uid(), range: "B3:AF14", op: "=", value: "L", bg: "#FEF0C7", color: "#93370D", bold: true, enabled: true },
    { id: uid(), range: "AJ3:AJ14", op: "<", value: "75", bg: "#FEE4E2", color: "#B42318", bold: true, enabled: true },
  );
  return { sheets: [s], active: 0 };
}

export function resultSheet(): Workbook {
  const s = emptySheet("Result Sheet");
  const subjects = ["English", "Urdu", "Mathematics", "Science", "Islamiat", "Computer"];
  const hIdx = styleIdx(s, HDR);
  putCell(s, 1, 0, "Roll No", hIdx);
  putCell(s, 1, 1, "Student Name", hIdx);
  subjects.forEach((sub, i) => putCell(s, 1, 2 + i * 2, `${sub} (Obt.)`, hIdx));
  subjects.forEach((sub, i) => putCell(s, 1, 3 + i * 2, `${sub} (Max)`, hIdx));
  putCell(s, 1, 14, "Total Obt.", hIdx);
  putCell(s, 1, 15, "Total Max", hIdx);
  putCell(s, 1, 16, "Percentage", hIdx);
  putCell(s, 1, 17, "Grade", hIdx);
  putCell(s, 1, 18, "Position", hIdx);
  s.rowH[1] = 30;
  for (let i = 0; i < 10; i++) {
    const r = i + 2;
    putCell(s, r, 0, i + 1, CELL_BC);
    putCell(s, r, 1, SAMPLE_NAMES[i], CELLB);
    for (let j = 0; j < subjects.length; j++) {
      putCell(s, r, 2 + j * 2, 55 + ((i * 7 + j * 11) % 40), CELL_BC);
      putCell(s, r, 3 + j * 2, 100, CELL_BC);
    }
    putCell(s, r, 14, `=SUM(C${r + 1},E${r + 1},G${r + 1},I${r + 1},K${r + 1},M${r + 1})`, CELL_BC);
    putCell(s, r, 15, `=SUM(D${r + 1},F${r + 1},H${r + 1},J${r + 1},L${r + 1},N${r + 1})`, CELL_BC);
    putCell(s, r, 16, `=O${r + 1}/P${r + 1}*100`, styleIdx(s, { ...CELL_BC, numFmt: "0.0" }));
    putCell(s, r, 17, `=IF(Q${r + 1}>=80,"A+",IF(Q${r + 1}>=70,"A",IF(Q${r + 1}>=60,"B",IF(Q${r + 1}>=50,"C",IF(Q${r + 1}>=40,"D","F")))))`, CELL_BC);
    putCell(s, r, 18, "", CELL_BC);
  }
  finish(s, "Student Result Sheet — Grade Calculator", 19, [56, 150, ...Array(12).fill(64), 76, 76, 82, 60, 76], 2);
  s.condFmt.push(
    { id: uid(), range: "R3:R12", op: "=", value: "F", bg: "#FEE4E2", color: "#B42318", bold: true, enabled: true },
    { id: uid(), range: "R3:R12", op: "contains", value: "A", bg: "#E3F3EB", color: "#0A5C40", bold: true, enabled: true },
  );
  return { sheets: [s], active: 0 };
}

export function feeSheet(): Workbook {
  const s = emptySheet("Fee Register");
  const hIdx = styleIdx(s, HDR);
  const heads = ["Sr", "Student Name", "Class", "Monthly Fee", "Admission Fee", "Discount", "Payable", "Paid", "Balance", "Status", "Date"];
  heads.forEach((h, i) => putCell(s, 1, i, h, hIdx));
  s.rowH[1] = 28;
  const fee = [3500, 3200, 4000, 3000, 3800, 3500, 4200, 3100, 3600, 3900];
  for (let i = 0; i < 10; i++) {
    const r = i + 2;
    putCell(s, r, 0, i + 1, CELL_BC);
    putCell(s, r, 1, SAMPLE_NAMES[i], CELLB);
    putCell(s, r, 2, ["Class 6", "Class 7", "Class 8", "Class 9", "Class 10"][i % 5], CELL_BC);
    putCell(s, r, 3, fee[i], MONEY);
    putCell(s, r, 4, i % 3 === 0 ? 5000 : 0, MONEY);
    putCell(s, r, 5, i % 4 === 0 ? 500 : 0, MONEY);
    putCell(s, r, 6, `=D${r + 1}+E${r + 1}-F${r + 1}`, MONEY);
    putCell(s, r, 7, i % 3 === 0 ? `=G${r + 1}` : Math.round(fee[i] / 2), MONEY);
    putCell(s, r, 8, `=G${r + 1}-H${r + 1}`, MONEY);
    putCell(s, r, 9, `=IF(I${r + 1}=0,"Paid","Pending")`, CELL_BC);
    putCell(s, r, 10, "", CELL_BC);
  }
  const tRow = 12;
  putCell(s, tRow, 1, "TOTALS", styleIdx(s, TOTAL));
  ["D", "E", "F", "G", "H", "I"].forEach((col, k) => {
    putCell(s, tRow, 3 + k, `=SUM(${col}3:${col}12)`, k >= 3 ? MONEY_T : TOTAL);
  });
  finish(s, "School Fee Management Register", 11, [40, 150, 80, 90, 90, 70, 90, 90, 90, 84, 92], 2);
  s.condFmt.push({ id: uid(), range: "J3:J12", op: "=", value: "Pending", bg: "#FEF0C7", color: "#93370D", bold: true, enabled: true });
  return { sheets: [s], active: 0 };
}

export function payrollSheet(): Workbook {
  const s = emptySheet("Payroll");
  const hIdx = styleIdx(s, HDR);
  const heads = ["Emp ID", "Employee Name", "Designation", "Basic Salary", "Allowances", "Overtime", "Gross", "Tax", "Deductions", "Net Salary"];
  heads.forEach((h, i) => putCell(s, 1, i, h, hIdx));
  s.rowH[1] = 28;
  const desig = ["Teacher", "Accountant", "Clerk", "Librarian", "Lab Assistant", "Peon", "Principal", "Receptionist", "Driver", "Guard"];
  for (let i = 0; i < 10; i++) {
    const r = i + 2;
    putCell(s, r, 0, `EMP-${String(i + 1).padStart(3, "0")}`, CELL_BC);
    putCell(s, r, 1, SAMPLE_NAMES[i], CELLB);
    putCell(s, r, 2, desig[i], CELLB);
    putCell(s, r, 3, 35000 + i * 6500, MONEY);
    putCell(s, r, 4, 5000 + (i % 3) * 2500, MONEY);
    putCell(s, r, 5, (i % 2) * 3000, MONEY);
    putCell(s, r, 6, `=D${r + 1}+E${r + 1}+F${r + 1}`, MONEY);
    putCell(s, r, 7, `=ROUND(G${r + 1}*0.02,0)`, MONEY);
    putCell(s, r, 8, 1200, MONEY);
    putCell(s, r, 9, `=G${r + 1}-H${r + 1}-I${r + 1}`, MONEY);
  }
  const tRow = 12;
  putCell(s, tRow, 1, "TOTALS", styleIdx(s, TOTAL));
  ["D", "E", "F", "G", "H", "I", "J"].forEach((col, k) => {
    putCell(s, tRow, 3 + k, `=SUM(${col}3:${col}12)`, k >= 3 ? MONEY_T : TOTAL);
  });
  finish(s, "Monthly Salary & Payroll Sheet", 10, [66, 150, 110, 92, 92, 76, 100, 76, 90, 106], 2);
  return { sheets: [s], active: 0 };
}

export function budgetSheet(): Workbook {
  const s = emptySheet("Budget");
  const hIdx = styleIdx(s, HDR);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  putCell(s, 1, 0, "Category", hIdx);
  months.forEach((m, i) => putCell(s, 1, 1 + i, m, hIdx));
  putCell(s, 1, 13, "Yearly Total", hIdx);
  putCell(s, 1, 14, "Monthly Avg", hIdx);
  s.rowH[1] = 28;
  const items: Array<[string, number]> = [
    ["Rent", 45000], ["Utilities", 12000], ["Groceries", 28000], ["Transport", 9000],
    ["Education", 15000], ["Health", 7000], ["Internet", 4500], ["Savings", 20000],
  ];
  for (let i = 0; i < items.length; i++) {
    const r = i + 2;
    putCell(s, r, 0, items[i][0], styleIdx(s, { ...CELLB, b: true }));
    for (let m = 0; m < 12; m++) {
      putCell(s, r, 1 + m, Math.round(items[i][1] * (0.92 + ((i * 3 + m * 7) % 5) * 0.04)), MONEY);
    }
    putCell(s, r, 13, `=SUM(B${r + 1}:M${r + 1})`, MONEY);
    putCell(s, r, 14, `=N${r + 1}/12`, MONEY);
  }
  const tRow = 10;
  putCell(s, tRow, 0, "TOTAL", styleIdx(s, TOTAL));
  months.forEach((_, m) => putCell(s, tRow, 1 + m, `=SUM(${colName(1 + m)}3:${colName(1 + m)}10)`, MONEY_T));
  putCell(s, tRow, 13, `=SUM(N3:N10)`, MONEY_T);
  putCell(s, tRow, 14, `=O10/12`, MONEY_T);
  finish(s, "Family / Office Budget Tracker", 15, [130, ...Array(12).fill(74), 100, 100], 2);
  return { sheets: [s], active: 0 };
}

export function invoiceSheet(): Workbook {
  const s = emptySheet("Invoice");
  const hIdx = styleIdx(s, HDR);
  putCell(s, 1, 0, "Your Company / Shop Name", styleIdx(s, { b: true, fontSize: 16 }));
  putCell(s, 2, 0, "Address line • Phone • Email", styleIdx(s, { color: "#666666" }));
  putCell(s, 3, 0, "INVOICE #", styleIdx(s, { b: true }));
  putCell(s, 3, 1, "INV-2026-001");
  putCell(s, 4, 0, "Date:", styleIdx(s, { b: true }));
  putCell(s, 4, 1, new Date().toISOString().slice(0, 10));
  putCell(s, 5, 0, "Bill To:", styleIdx(s, { b: true }));
  putCell(s, 5, 1, "Customer name & address");
  const headRow = 7;
  ["Item", "Qty", "Rate", "Amount"].forEach((h, i) => putCell(s, headRow, i, h, hIdx));
  for (let i = 0; i < 8; i++) {
    const r = headRow + 1 + i;
    putCell(s, r, 0, "", CELLB);
    putCell(s, r, 1, "", CELL_BC);
    putCell(s, r, 2, "", MONEY);
    putCell(s, r, 3, `=IF(OR(B${r + 1}="",C${r + 1}=""),"",B${r + 1}*C${r + 1})`, MONEY);
  }
  const t = headRow + 9;
  putCell(s, t, 2, "Subtotal", styleIdx(s, { b: true, align: "right" }));
  putCell(s, t, 3, `=SUM(D${headRow + 2}:D${headRow + 9})`, MONEY_T);
  putCell(s, t + 1, 2, "Tax %", styleIdx(s, { b: true, align: "right" }));
  putCell(s, t + 1, 3, 5, MONEY);
  putCell(s, t + 2, 2, "Grand Total", styleIdx(s, { b: true, align: "right", bg: "#FDF3D8" }));
  putCell(s, t + 2, 3, `=D${t + 1}*(1+D${t + 2}/100)`, styleIdx(s, { ...MONEY_T, b: true, fontSize: 13 }));
  finish(s, "Sales Invoice", 4, [230, 60, 90, 110], 0);
  s.frozen = { r: 0, c: 0 };
  return { sheets: [s], active: 0 };
}

export function marksheetSheet(): Workbook {
  const s = emptySheet("Marksheet");
  const hIdx = styleIdx(s, HDR);
  ["Subject", "Total Marks", "Obtained Marks", "Percentage", "Grade"].forEach((h, i) => putCell(s, 1, i, h, hIdx));
  s.rowH[1] = 28;
  const subs = ["English", "Urdu", "Mathematics", "Physics", "Chemistry", "Biology", "Pak Studies", "Islamiat"];
  subs.forEach((sub, i) => {
    const r = i + 2;
    putCell(s, r, 0, sub, CELLB);
    putCell(s, r, 1, 100, CELL_BC);
    putCell(s, r, 2, 60 + ((i * 13) % 36), CELL_BC);
    putCell(s, r, 3, `=C${r + 1}/B${r + 1}*100`, styleIdx(s, { ...CELL_BC, numFmt: "0.0" }));
    putCell(s, r, 4, `=IF(D${r + 1}>=80,"A+",IF(D${r + 1}>=70,"A",IF(D${r + 1}>=60,"B",IF(D${r + 1}>=50,"C",IF(D${r + 1}>=40,"D","F")))))`, CELL_BC);
  });
  const t = 10;
  putCell(s, t, 0, "GRAND TOTAL", styleIdx(s, TOTAL));
  putCell(s, t, 1, `=SUM(B3:B10)`, TOTAL);
  putCell(s, t, 2, `=SUM(C3:C10)`, TOTAL);
  putCell(s, t, 3, `=C11/B11*100`, styleIdx(s, { ...TOTAL, numFmt: "0.0" }));
  putCell(s, t, 4, `=IF(D11>=80,"A+ — Excellent",IF(D11>=70,"A — Very Good",IF(D11>=60,"B — Good",IF(D11>=50,"C — Fair","Needs Improvement"))))`, TOTAL);
  const d = 12;
  putCell(s, d, 0, "Division", styleIdx(s, { b: true }));
  putCell(s, d, 1, `=IF(D11>=80,"First Division",IF(D11>=60,"Second Division",IF(D11>=45,"Third Division","Fail")))`);
  finish(s, "Student Marksheet & Grade Calculator", 5, [150, 90, 110, 90, 170], 2);
  s.condFmt.push({ id: uid(), range: "D3:D10", op: "<", value: "40", bg: "#FEE4E2", color: "#B42318", bold: true, enabled: true });
  return { sheets: [s], active: 0 };
}

export const SHEET_TEMPLATES: Array<{ id: string; name: string; desc: string; icon: string; build: () => Workbook }> = [
  { id: "attendance", name: "Attendance Register", desc: "Monthly attendance for 10 students with COUNTIF totals & %.", icon: "calendar", build: attendanceSheet },
  { id: "result", name: "Student Result Sheet", desc: "Subject marks, totals, percentage, auto grades & positions.", icon: "award", build: resultSheet },
  { id: "marksheet", name: "Marksheet + Grade Calculator", desc: "Per-subject grading with division calculator.", icon: "clipboard", build: marksheetSheet },
  { id: "fee", name: "Fee Management", desc: "Fee register with discounts, paid/due balance and status.", icon: "wallet", build: feeSheet },
  { id: "payroll", name: "Salary & Payroll", desc: "Basic → allowances → tax → net salary with totals.", icon: "banknote", build: payrollSheet },
  { id: "budget", name: "Budget Tracker", desc: "12-month budget with yearly totals & averages.", icon: "trending", build: budgetSheet },
  { id: "invoice", name: "Sales Invoice", desc: "Clean invoice with tax & grand total formulas.", icon: "receipt", build: invoiceSheet },
];
