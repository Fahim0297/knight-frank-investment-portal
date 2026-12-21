// Line drawings standing in for photos on sample listings, one per asset class.

const DRAWINGS: Record<string, React.ReactNode> = {
  industrial: (
    <>
      <path d="M60 150V96l40-18v18l40-18v18l40-18v18l40-18v72" />
      <path d="M60 150h200" />
      <path d="M84 150v-30h28v30M128 150v-30h28v30M172 150v-30h28v30" />
      <path d="M224 150v-22h20v22" className="stroke-kf-red" />
    </>
  ),
  retail: (
    <>
      <path d="M70 150V86h180v64" />
      <path d="M62 86l12-22h172l12 22" />
      <path d="M62 86c0 10 15 10 15 0 0 10 15 10 15 0 0 10 15 10 15 0 0 10 15 10 15 0 0 10 15 10 15 0 0 10 15 10 15 0 0 10 15 10 15 0 0 10 15 10 15 0 0 10 15 10 15 0 0 10 15 10 15 0 0 10 15 10 15 0 0 10 15 10 15 0 0 10 16 10 16 0" className="stroke-kf-red" />
      <path d="M86 150v-40h40v40M146 150v-40h88v26h-88" />
      <path d="M50 150h220" />
    </>
  ),
  offices: (
    <>
      <path d="M118 150V46h56v104M174 150V78h40v72M86 150V96h32" />
      <path d="M130 60h32M130 74h32M130 88h32M130 102h32M130 116h32M130 130h32" />
      <path d="M184 92h20M184 106h20M184 120h20M184 134h20M96 110h14M96 124h14M96 138h14" />
      <path d="M146 46V34" className="stroke-kf-red" />
      <path d="M60 150h200" />
    </>
  ),
  hotels: (
    <>
      <path d="M100 150V54h120v96" />
      <path d="M100 54l60-16 60 16" />
      <path d="M114 72h20M150 72h20M186 72h20M114 92h20M150 92h20M186 92h20M114 112h20M186 112h20" />
      <path d="M144 150v-30h32v30" />
      <path d="M132 120h56" className="stroke-kf-red" />
      <path d="M60 150h200" />
    </>
  ),
  mixed_use: (
    <>
      <path d="M92 150V70h52v80M144 150V40h44v110M188 150v-56h40v56" />
      <path d="M92 116h52M188 118h40" />
      <path d="M104 84h28M104 98h28M156 54h20M156 70h20M156 86h20M156 102h20M156 118h20M198 106h20" />
      <path d="M100 150v-22h36v22" className="stroke-kf-red" />
      <path d="M60 150h200" />
    </>
  ),
  other: (
    <>
      <path d="M90 150V84h140v66" />
      <path d="M80 84l80-36 80 36" />
      <path d="M108 150v-48M136 150v-48M184 150v-48M212 150v-48" />
      <path d="M150 150v-28h20v28" className="stroke-kf-red" />
      <path d="M60 150h200" />
    </>
  ),
};

export function AssetIllustration({ assetClassId }: { assetClassId: string }) {
  return (
    <svg
      viewBox="0 0 320 200"
      aria-hidden="true"
      className="h-full w-full bg-gradient-to-b from-[#f4f4f0] to-[#e6e6e0] fill-none stroke-kf-charcoal/45 [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:1.6]"
    >
      {DRAWINGS[assetClassId] ?? DRAWINGS.other}
    </svg>
  );
}
