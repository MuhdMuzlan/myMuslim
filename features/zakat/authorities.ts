// Collection authorities from JAWHAR. Keep destinations fixed, without user data or referral parameters.
export const directory =
  "https://www.jawhar.gov.my/en/zakat-and-general-source-mal/zakat-management-agencies/";
export const authorities: Record<string, { name: string; url: string }> = {
  Johor: {
    name: "Majlis Agama Islam Negeri Johor",
    url: "https://www.maij.gov.my/",
  },
  Kedah: {
    name: "Lembaga Zakat Negeri Kedah",
    url: "https://www.lznk.com.my/bayaran-zakat/",
  },
  Kelantan: {
    name: "Majlis Agama Islam dan Adat Istiadat Melayu Kelantan",
    url: "https://epembayar.e-maik.my/",
  },
  Melaka: { name: "Zakat Melaka", url: "https://www.izakat.com/" },
  "Negeri Sembilan": {
    name: "Majlis Agama Islam Negeri Sembilan",
    url: "https://www.mains.gov.my/",
  },
  Pahang: {
    name: "Pusat Kutipan Zakat Pahang",
    url: "https://zakatpahang.my/",
  },
  Perak: {
    name: "Majlis Agama Islam dan ‘Adat Melayu Perak",
    url: "https://ezakat.maiamp.gov.my/zapar/",
  },
  Perlis: {
    name: "Majlis Agama Islam dan Adat Istiadat Melayu Perlis",
    url: "https://www.maips.gov.my/",
  },
  "Pulau Pinang": { name: "Zakat MAINPP", url: "https://zakat.mainpp.gov.my/" },
  Sabah: {
    name: "Bahagian Zakat dan Fitrah · MUIS",
    url: "https://appszakat.sabah.gov.my/",
  },
  Sarawak: { name: "Tabung Baitulmal Sarawak", url: "https://www.tbs.org.my/" },
  Selangor: {
    name: "Lembaga Zakat Selangor",
    url: "https://www.zakatselangor.com.my/",
  },
  Terengganu: {
    name: "Majlis Agama Islam dan Adat Melayu Terengganu",
    url: "https://www.maidam.gov.my/",
  },
  "Wilayah Persekutuan": {
    name: "Pusat Pungutan Zakat · MAIWP",
    url: "https://www.zakat.com.my/",
  },
};
