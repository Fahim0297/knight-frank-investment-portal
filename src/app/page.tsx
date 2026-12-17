import Image from "next/image";

// Placeholder until the portal screens are built (Step 2 onwards).
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-kf-stone p-8 text-center">
      <Image src="/brand/knight-frank-logo-red.png" alt="Knight Frank" width={110} height={41} priority />
      <p className="text-sm tracking-widest uppercase">Global Investment Portal: prototype in progress</p>
    </main>
  );
}
