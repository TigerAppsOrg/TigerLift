import loadingVideo from "/loading.webm";

export default function LoadingIcon({ className = "" }) {
  return (
    <div
      role="status"
      className={`h-screen flex flex-col justify-center items-center gap-1 opacity-75 ${className}`}
    >
      {/* muted is required for autoplay; playsInline stops iPhones from
          opening it full screen. */}
      <video
        src={loadingVideo}
        autoPlay
        loop
        muted
        playsInline
        aria-hidden="true"
        className="w-16 h-16 mt-4 object-contain"
      />
    </div>
  );
}