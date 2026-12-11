"use client";
import { use } from "react";
import DocEditor from "@/components/docs/DocEditor";

export default function DocPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <DocEditor fileId={id} />;
}
