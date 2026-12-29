export function compactTokens(value: number) {
  const units = ["", "K", "M", "B", "T", "P"];
  let i = 0;
  while (value >= 999.995 && i < units.length - 1) {
    i++;
    value /= 1000;
  }
  return value.toLocaleString("id-ID", { maximumFractionDigits: 2 }) + units[i];
}
export function formatUsage(input: number, output: number) {
  return [input, output, input + output]
    .map(
      (x, i) =>
        x.toLocaleString("id-ID") + " token " + ["masuk", "keluar", "total"][i],
    )
    .join(" · ");
}
