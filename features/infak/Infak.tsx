import { QrCode } from "lucide-react";
import { Popup } from "@/components/Popup";
export function Infak() {
  return (
    <Popup
      label={
        <>
          <QrCode />
          QR Infak
        </>
      }
      title="Masjid Infak"
    >
      <p>
        Choose the masjid in Jiwa Amal’s QRMasjid directory. Confirm the QR is
        current with the masjid and match the recipient name in your banking app
        before paying.
      </p>
      <a
        href="https://jiwaamal.org.my/qrmasjid/"
        target="_blank"
        rel="noreferrer"
      >
        Open QRMasjid directory ↗
      </a>
    </Popup>
  );
}
