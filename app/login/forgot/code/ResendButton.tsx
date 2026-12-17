"use client";
import { useEffect, useState } from "react";

/** «Отправить код ещё раз» — доступна через 60 секунд после прошлого письма. Сервер проверяет паузу сам. */
export function ResendButton({ wait, label, waitLabel }: { wait: number; label: string; waitLabel: string }) {
  const [left, setLeft] = useState(wait);
  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  return (
    <button type="submit" data-testid="resend" disabled={left > 0}
      className="btn metal-silver !min-h-10 !px-4 !py-1.5 disabled:!opacity-60 disabled:!cursor-not-allowed">
      {left > 0 ? waitLabel.replace("{n}", String(left)) : label}
    </button>
  );
}
