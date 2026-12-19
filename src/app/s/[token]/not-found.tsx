/** Neznámý i zrušený sdílecí odkaz: stejná stránka 404 (plán 5.8), bez odkazů do zbytku webu. */
export default function SharedNotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-5 py-20">
      <div className="w-full max-w-md rounded-[20px] bg-wash p-8 text-center sm:p-10">
        <h1 className="font-heading text-[26px] font-bold leading-tight text-ink">Odkaz neplatí</h1>
        <p className="mt-3 text-base text-ink-2">Recept už není sdílený, nebo je adresa chybná.</p>
      </div>
    </div>
  );
}
