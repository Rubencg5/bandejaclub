// El logo se sirve desde /public (los assets de Lovable no existen fuera de Lovable).
const LOGO_SRC = "/icons/icon-192.png";

export function BrandLogo() {
  return (
    <>
      <img src={LOGO_SRC} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-lg object-contain" />
      <span className="font-display text-xl font-bold text-foreground">bandeja</span>
    </>
  );
}
