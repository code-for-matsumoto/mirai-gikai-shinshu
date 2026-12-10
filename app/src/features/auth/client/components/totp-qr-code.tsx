import { encode } from "uqr";

/**
 * 認証アプリで読み取る QR コード。otpauth:// の URI を、黒と白の升目にして描く。
 * 升目は文字と同じ色（text-ink）、背景は白にする（読み取りやすさのため、
 * 濃い色と白の組から変えない）。
 */
export function TotpQrCode({ uri }: { uri: string }) {
  const { size, data } = encode(uri, { ecc: "M", border: 2 });
  const path = data
    .flatMap((row, y) =>
      row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))
    )
    .join("");
  return (
    <svg
      role="img"
      aria-label="認証アプリで読み取る QR コード"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="size-48 bg-surface text-ink"
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}
