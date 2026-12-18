import zones from "./zones.json";
export const places = zones.flatMap((z) => {
  const districts = z.daerah.replace(
    "Zon Khas Daerah Rompin, (Mukim Rompin, Mukim Endau, Mukim Pontian)",
    "Mukim Rompin, Mukim Endau, Mukim Pontian",
  );
  return districts
    .split(/,\s*/)
    .map((value) => ({
      zone: z.jakimCode,
      area: value.trim(),
      state: z.negeri,
    }));
});
