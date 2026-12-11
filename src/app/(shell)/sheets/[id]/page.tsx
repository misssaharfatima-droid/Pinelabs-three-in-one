"use client";
import { use } from "react";
import SheetWorkbench from "@/components/sheets/SheetWorkbench";

export default function SheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <SheetWorkbench fileId={id} />;
}
