// Loading placeholder from the Figma "Skeleton/Ride Card" component
// (node 211:204), the same outline as the shared ride card. Mobile (211:180)
// has a shorter second route line and a small footer button.

// Figma "Skeleton/Block" (211:179): a muted block that pulses.
export const SkeletonBlock = ({ className = "" }) => (
  <div className={`bg-surface-muted rounded animate-pulse ${className}`} />
);

export default function RideCardSkeleton({ className = "" }) {
  return (
    <div
      aria-hidden="true"
      className={`bg-surface border border-line rounded-lg p-5 flex flex-col gap-6 ${className}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <SkeletonBlock className="w-24 h-6" />
          <SkeletonBlock className="w-16 h-2.5" />
        </div>
        <SkeletonBlock className="w-24 h-6 rounded-full" />
      </div>
      <div className="flex flex-col gap-2">
        <SkeletonBlock className="w-40 h-5" />
        <SkeletonBlock className="w-[190px] md:w-[230px] max-w-full h-5" />
      </div>
      <div className="flex flex-col gap-3">
        <SkeletonBlock className="w-[120px] h-2.5" />
        <SkeletonBlock className="w-24 h-9 md:w-full md:h-control" />
      </div>
    </div>
  );
}
