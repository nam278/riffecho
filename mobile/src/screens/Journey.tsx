/** Hành trình placeholder — the full Tây Du Ký game lands in P3 (spec §6.6). */
export function JourneyScreen() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
      <h1 className="text-xl font-black">Hành trình</h1>
      <p className="text-sm text-stone-600 dark:text-stone-400">
        Lộ trình thỉnh kinh cùng Tôn Ngộ Không sẽ mở ở giai đoạn sau. Cứ học
        đều mỗi ngày là tiến bộ rồi.
      </p>
    </main>
  );
}
