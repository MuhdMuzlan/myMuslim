const months =
  "Muharram|Safar|Rabiulawal|Rabiulakhir|Jamadilawal|Jamadilakhir|Rejab|Syaaban|Ramadan|Syawal|Zulkaedah|Zulhijjah".split(
    "|",
  );

export function hijri(value?: string) {
  if (!value) return "";
  const [y, m, d] = value.split("-").map(Number);
  return d + " " + months[m - 1] + " " + y + "H";
}
