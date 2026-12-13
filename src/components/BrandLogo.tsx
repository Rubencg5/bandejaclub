import logoAsset from "@/assets/bandeja-logo-pelota-negro.png.asset.json";

export function BrandLogo() {
  return (
    <>
      <img src={logoAsset.url} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-lg object-contain" />
      <span className="font-display text-xl font-bold text-foreground">bandeja</span>
    </>
  );
}