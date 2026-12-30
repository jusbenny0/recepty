import { Navbar } from "@/components/Navbar";

export default function RecipesLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Navbar showAddButton={true} authPending phone="bar" />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-5 py-6 lg:px-10 lg:py-10">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
          <div className="h-8 w-40 rounded-sm bg-wash lg:h-10 lg:w-64" />
          <div className="h-4 w-20 rounded-sm bg-wash" />
        </div>

        <div className="space-y-5">
          <div className="h-12 w-full rounded-sm bg-wash" />
          <div className="grid grid-cols-2 gap-x-3 gap-y-3 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="rounded-sm bg-wash p-2">
                <div className="aspect-4/3 w-full rounded-sm bg-rule-strong" />
                <div className="space-y-2 px-1.5 pt-2.5 pb-1">
                  <div className="h-4 w-4/5 rounded-sm bg-rule-strong" />
                  <div className="h-3 w-2/5 rounded-sm bg-rule-strong" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
