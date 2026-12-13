/**
 * Settings shell placeholder — the five-tab settings UI lands in ticket
 * #166 (P1.4). The tab exists now so navigation matches the spec (§6.1).
 */
export function SettingsScreen() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
      <h1 className="text-xl font-black">Cài đặt</h1>
      <p className="text-sm text-stone-600">
        Tuỳ chỉnh giao diện, phụ đề, giọng nói và AI sẽ có ở bước tiếp theo.
      </p>
    </main>
  );
}
