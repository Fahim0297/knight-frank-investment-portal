import Image from "next/image";

/** The Knight Frank logo, in red for light backgrounds or white for dark ones. */
export function Logo({ tone = "red", height = 36 }: { tone?: "red" | "white" | "charcoal"; height?: number }) {
  const width = Math.round((height * 275) / 102);
  return <Image src={`/brand/knight-frank-logo-${tone}.png`} alt="Knight Frank" width={width} height={height} priority />;
}
