"use client";
/* Urdu on-screen keyboard + phonetic reference */
import React, { useState } from "react";
import { Keyboard, X, Type } from "lucide-react";
import { URDU_KB_ROWS, URDU_AIRAAB, insertAtCaret } from "@/lib/urdu";
import { cx } from "@/lib/utils";

export function UrduKeyboard({ onClose, phonetic, onTogglePhonetic, rtl }: {
  onClose: () => void; phonetic: boolean; onTogglePhonetic: () => void; rtl: boolean;
}) {
  const [shift, setShift] = useState(false);
  const [help, setHelp] = useState(false);

  const type = (ch: string) => {
    insertAtCaret(ch);
  };

  return (
    <div className="menu-pop anim-pop no-print absolute bottom-full left-1/2 z-[130] mb-2 w-[560px] max-w-[94vw] -translate-x-1/2 p-3" style={{ boxShadow: "var(--shadow-float)" }}>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-[12px] font-bold">
          <Keyboard size={14} /> اردو کی بورڈ
          <span className="chip !text-[10px]">InPage-style</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button className={cx("btn !py-1 !px-2.5 text-[11.5px]", phonetic ? "btn-soft" : "btn-outline")} onClick={onTogglePhonetic}>
            <Type size={12} /> Phonetic {phonetic ? "ON" : "OFF"}
          </button>
          <button className="icon-btn !h-7 !w-7" onClick={() => setHelp((h) => !h)} title="Phonetic map">?</button>
          <button className="icon-btn !h-7 !w-7" onClick={onClose}><X size={14} /></button>
        </div>
      </div>

      {help ? (
        <div className="rounded-lg border p-3 text-[11.5px] leading-relaxed" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }} dir="ltr">
          <div className="mb-1 font-bold">Phonetic typing map (with Phonetic ON):</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 sm:grid-cols-3">
            <span><b>a</b> ا · <b>A</b> آ</span><span><b>b</b> ب · <b>p</b> پ</span>
            <span><b>t</b> ت · <b>T</b> ٹ</span><span><b>d</b> د · <b>D</b> ڈ</span>
            <span><b>r</b> ر · <b>R</b> ڑ</span><span><b>z</b> ز · <b>Z</b> ژ</span>
            <span><b>s</b> س · <b>S</b> ص</span><span><b>c</b> چ · <b>x</b> ص</span>
            <span><b>j</b> ج · <b>J</b> ز</span><span><b>h</b> ہ · <b>H</b> ح</span>
            <span><b>kh</b> خ · <b>gh</b> غ</span><span><b>sh</b> ش · <b>ch</b> چ</span>
            <span><b>k</b> ک · <b>q</b> ق</span><span><b>g</b> گ · <b>f</b> ف</span>
            <span><b>l</b> ل · <b>m</b> م</span><span><b>n</b> ن · <b>N</b> ں</span>
            <span><b>o/w/u</b> و</span><span><b>y/e/i</b> ی</span>
            <span><b>th/ph/bh</b> تھ پھ بھ</span><span><b>aa</b> آ · <b>ee</b> ی</span>
            <span><b>oo</b> و · <b>ai</b> ای</span><span><b>,</b> ، · <b>?</b> ؟</span>
          </div>
          <div className="mt-1.5 text-ink3">Type letters; they convert as you go. Press space/enter to finish a word.</div>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1" dir="ltr">
            {URDU_KB_ROWS.map((row, ri) => (
              <div key={ri} className="flex gap-1">
                {row.map((k, ki) => (
                  <button key={ki} className="group relative flex-1 rounded-md border px-0 py-1.5 text-center transition-colors hover:bg-brandsoft" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }} onClick={() => type(k.ch)} title={`${k.ch} = ${k.sub}`}>
                    <span className="urdu-suggest block text-[15px] leading-none" style={{ fontFamily: "'Noto Nastaliq Urdu', serif" }}>{k.ch}</span>
                    <span className="mt-0.5 block text-[9px] leading-none text-ink3">{k.sub}</span>
                  </button>
                ))}
              </div>
            ))}
            <div className="flex gap-1">
              {URDU_AIRAAB.map(([name, ch]) => (
                <button key={name} className="flex-1 rounded-md border py-1.5 text-center transition-colors hover:bg-brandsoft" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }} onClick={() => type(ch)} title={name}>
                  <span className="text-[13px]" style={{ fontFamily: "'Noto Nastaliq Urdu', serif" }}>{ch}</span>
                </button>
              ))}
              <button className="flex-1 rounded-md border py-1.5 text-center text-[12px]" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }} onClick={() => type(" ")}>␣</button>
              <button className="flex-1 rounded-md border py-1.5 text-center text-[12px]" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }} onClick={() => type("\u200D")}>ZWJ</button>
              <button className="flex-[2] rounded-md border py-1.5 text-center text-[12px]" style={{ borderColor: "var(--border)", background: "var(--surface-3)" }} onClick={() => type("\b")}>⌫</button>
            </div>
          </div>
          <div className="mt-1.5 text-center text-[10.5px] text-ink3" dir={rtl ? "rtl" : "ltr"}>
            براہِ راست فونیٹک ٹائپنگ کے لیے Phonetic آن رکھیں — بٹن دبانے کی ضرورت نہیں
          </div>
        </>
      )}
    </div>
  );
}
