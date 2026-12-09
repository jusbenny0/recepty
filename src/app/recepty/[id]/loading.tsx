import { Navbar } from "@/components/Navbar";

export default function RecipeDetailLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Navbar showAddButton={false} />

      <main className="mx-auto w-full max-w-[1200px] flex-1 space-y-10 px-5 py-6 pb-28 lg:px-10 lg:py-10 lg:pb-16">
        {/* Back link skeleton */}
        <div className="h-6 w-32 rounded-full bg-wash" />

        {/* Hero skeleton: fotka + název/meta */}
        <div className="grid grid-cols-1 gap-8 pb-2 lg:grid-cols-2 lg:gap-12">
          <div className="order-2 space-y-4 lg:order-1">
            <div className="space-y-3">
              <div className="h-8 w-4/5 rounded-full bg-wash lg:h-11" />
              <div className="h-4 w-1/2 rounded-full bg-wash" />
            </div>
            <div className="space-y-2">
              <div className="h-4 w-full rounded-full bg-wash" />
              <div className="h-4 w-3/4 rounded-full bg-wash" />
            </div>
            <div className="flex gap-3">
              <div className="h-4 w-16 rounded-full bg-wash" />
              <div className="h-4 w-20 rounded-full bg-wash" />
            </div>
          </div>
          <div className="order-1 lg:order-2">
            <div className="aspect-4/3 w-full rounded-[20px] bg-wash" />
          </div>
        </div>

        {/* Variations skeleton */}
        <div className="flex gap-3">
          <div className="h-11 w-24 rounded-full bg-wash" />
          <div className="h-11 w-28 rounded-full bg-wash" />
        </div>

        {/* Body skeleton: suroviny + postup */}
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-6 rounded-[20px] bg-wash p-6 lg:col-span-4 lg:p-8">
            <div className="space-y-3">
              <div className="h-4 w-24 rounded-full bg-paper" />
              <div className="h-11 w-44 rounded-full bg-paper" />
            </div>
            <div className="space-y-3 pt-4">
              <div className="h-6 w-24 rounded-full bg-paper" />
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-10 w-full rounded-full bg-paper" />
              ))}
            </div>
          </div>

          <div className="space-y-6 lg:col-span-8">
            <div className="h-7 w-40 rounded-full bg-wash" />
            <div className="space-y-6">
              {[1, 2, 3, 4].map((step) => (
                <div key={step} className="flex items-start gap-4">
                  <div className="h-10 w-10 shrink-0 rounded-full bg-wash" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-full rounded-full bg-wash" />
                    <div className="h-4 w-5/6 rounded-full bg-wash" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
