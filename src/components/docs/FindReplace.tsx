"use client";
/* Find & Replace panel for the doc editor */
import React, { useRef, useState } from "react";
import { X, ArrowDown, ArrowUp, Replace } from "lucide-react";
import { cx } from "@/lib/utils";

export function FindReplace({ flowRef, onClose }: { flowRef: React.RefObject<HTMLDivElement | null>; onClose: () => void }) {
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [count, setCount] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const countMatches = (needle: string) => {
    const el = flowRef.current;
    if (!el || !needle) { setCount(0); return; }
    const text = el.textContent ?? "";
    let n = 0;
    let i = 0;
    const hay = matchCase ? text : text.toLowerCase();
    const nee = matchCase ? needle : needle.toLowerCase();
    while ((i = hay.indexOf(nee, i)) !== -1) { n++; i += nee.length; }
    setCount(n);
  };

  const onChangeFind = (v: string) => {
    setFind(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => countMatches(v), 250);
  };

  const replaceAll = () => {
    const el = flowRef.current;
    if (!el || !find) return;
    let replacements = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    const flag = matchCase ? "g" : "gi";
    const esc = find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(esc, flag);
    for (const node of nodes) {
      const before = node.data;
      const after = before.replace(re, () => { replacements++; return replace; });
      if (after !== before) node.data = after;
    }
    setCount(0);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    alert(`${replacements} replacement${replacements === 1 ? "" : "s"} made.`);
  };

  return (
    <div className="menu-pop anim-pop no-print absolute right-4 top-2 z-[130] w-[300px] p-3" style={{ boxShadow: "var(--shadow-float)" }}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12px] font-bold">Find &amp; Replace</span>
        <button className="icon-btn !h-6 !w-6" onClick={onClose}><X size={14} /></button>
      </div>
      <div className="space-y-2">
        <div className="flex gap-1.5">
          <input className="input" placeholder="Find…" value={find} onChange={(e) => onChangeFind(e.target.value)} autoFocus />
          <div className="flex items-center whitespace-nowrap px-1 text-[11px] text-ink3">{count} hit{count === 1 ? "" : "s"}</div>
        </div>
        <input className="input" placeholder="Replace with…" value={replace} onChange={(e) => setReplace(e.target.value)} />
        <label className="flex items-center gap-2 text-[12px] text-ink2">
          <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> Match case
        </label>
        <div className="flex gap-2">
          <button className="btn btn-primary flex-1 !py-1.5" disabled={!find || count === 0} onClick={replaceAll}>
            <Replace size={13} /> Replace all
          </button>
        </div>
        <div className="flex gap-2 text-[11px] text-ink3">
          <span className="flex items-center gap-1"><ArrowDown size={11} /> matches counted live</span>
          <span className="flex items-center gap-1"><ArrowUp size={11} /> works on Urdu too</span>
        </div>
      </div>
    </div>
  );
}

export function cxExport() { return cx; }
