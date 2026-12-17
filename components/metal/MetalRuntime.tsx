"use client";
import { useEffect } from "react";
import { startMetal } from "@/lib/metal";

/** Один раз на странице: оживляет все <MetalSkin/>. */
export function MetalRuntime() {
  useEffect(() => startMetal("/scene-deep.webp"), []);
  return null;
}
