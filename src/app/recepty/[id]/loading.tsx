import { Navbar } from "@/components/Navbar";

export default function RecipeDetailLoading() {
  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc]">
      <Navbar showAddButton={false} />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 pb-28 md:pb-12 space-y-8">
        {/* Top Link & Actions Skeleton */}
        <div className="flex items-center justify-between gap-4">
          <div className="h-6 w-32 rounded-lg bg-slate-200/70 animate-pulse" />
          <div className="hidden md:flex items-center gap-3">
            <div className="h-11 w-24 rounded-xl bg-slate-200/80 animate-pulse" />
            <div className="h-11 w-28 rounded-xl bg-slate-200/60 animate-pulse" />
          </div>
        </div>

        {/* Hero Section Skeleton */}
        <div className="overflow-hidden rounded-3xl bg-white border border-slate-200/70 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
            {/* Photo Skeleton */}
            <div className="aspect-4/3 md:aspect-auto min-h-[280px] sm:min-h-[340px] w-full bg-slate-200/80 animate-pulse" />

            {/* Info Skeleton */}
            <div className="flex flex-col justify-center p-6 sm:p-8 space-y-4">
              <div className="h-9 w-4/5 rounded-xl bg-slate-200/80 animate-pulse" />
              <div className="space-y-2">
                <div className="h-4 w-full rounded-lg bg-slate-200/50 animate-pulse" />
                <div className="h-4 w-3/4 rounded-lg bg-slate-200/50 animate-pulse" />
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <div className="h-6 w-16 rounded-full bg-slate-100 animate-pulse" />
                <div className="h-6 w-20 rounded-full bg-slate-100 animate-pulse" />
              </div>
            </div>
          </div>
        </div>

        {/* Recipe Body: Ingredients & Instructions Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column (lg:col-span-5) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Servings Card Skeleton */}
            <div className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-3">
              <div className="h-5 w-28 rounded-md bg-slate-200/70 animate-pulse" />
              <div className="h-11 w-44 rounded-xl bg-slate-200/50 animate-pulse" />
            </div>

            {/* Ingredients Card Skeleton */}
            <div className="space-y-3">
              <div className="h-6 w-24 rounded-md bg-slate-200/80 animate-pulse" />
              <div className="divide-y divide-slate-100 rounded-3xl border border-slate-200/70 bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden p-2 space-y-2">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex items-center gap-3 p-3">
                    <div className="h-5 w-5 rounded-lg bg-slate-200/70 animate-pulse shrink-0" />
                    <div className="h-4 w-3/4 rounded-md bg-slate-200/50 animate-pulse" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column (lg:col-span-7) */}
          <div className="lg:col-span-7 space-y-8">
            {/* Instructions Skeleton */}
            <div className="rounded-3xl border border-slate-200/70 bg-white p-6 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-6">
              <div className="h-6 w-36 rounded-md bg-slate-200/80 animate-pulse border-b border-slate-100 pb-3" />
              <div className="space-y-5">
                {[1, 2, 3, 4].map((step) => (
                  <div key={step} className="flex items-start gap-3.5">
                    <div className="h-8 w-8 rounded-full bg-slate-200/70 animate-pulse shrink-0" />
                    <div className="flex-1 space-y-2 pt-1">
                      <div className="h-4 w-full rounded-md bg-slate-200/50 animate-pulse" />
                      <div className="h-4 w-5/6 rounded-md bg-slate-200/50 animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
