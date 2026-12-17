export function DemoBanner({ text }: { text: string }) {
  return (
    <div role="note" className="bg-amber-100 border-b-2 border-amber-400 text-amber-950 text-center px-4 py-2 font-semibold">
      ⚠ {text}
    </div>
  );
}
