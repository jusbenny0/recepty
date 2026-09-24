import { Navbar } from "@/components/Navbar";

export default function RecipesLoading() {
  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc]">
      <Navbar showAddButton={true} />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col gap-6">
          {/* Header Skeleton */}
          <div className="space-y-2">
            <div className="h-8 w-48 rounded-xl bg-slate-200/80 animate-pulse" />
            <div className="h-4 w-80 max-w-full rounded-lg bg-slate-200/50 animate-pulse" />
          </div>

          {/* Search & Tags Filter Skeleton */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="h-11 flex-1 rounded-xl bg-slate-200/70 animate-pulse" />
              <div className="h-11 w-32 rounded-xl bg-slate-200/50 animate-pulse hidden sm:block" />
            </div>
            <div className="flex items-center gap-2 overflow-hidden pt-0.5">
              <div className="h-11 w-28 rounded-xl bg-slate-200/80 animate-pulse shrink-0" />
              <div className="h-11 w-24 rounded-xl bg-slate-200/50 animate-pulse shrink-0" />
              <div className="h-11 w-24 rounded-xl bg-slate-200/50 animate-pulse shrink-0" />
              <div className="h-11 w-20 rounded-xl bg-slate-200/50 animate-pulse shrink-0" />
            </div>
          </div>

          {/* Recipe Cards Grid Skeleton */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col"
              >
                {/* 4:3 Image Skeleton */}
                <div className="aspect-4/3 w-full bg-slate-200/80 animate-pulse" />
                {/* Body */}
                <div className="p-5 sm:p-6 space-y-3">
                  <div className="h-6 w-3/4 rounded-lg bg-slate-200/80 animate-pulse" />
                  <div className="flex items-center gap-2 pt-1">
                    <div className="h-6 w-20 rounded-full bg-slate-100 animate-pulse" />
                    <div className="h-6 w-16 rounded-full bg-slate-100 animate-pulse" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
