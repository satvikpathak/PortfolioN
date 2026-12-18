import { ImageResponse } from "next/og";

export const alt = "Satvik Pathak, SDE/FDE";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          color: "#f3f2ef",
          backgroundColor: "#0b0b0b",
          backgroundImage: "radial-gradient(circle at 70% 40%, #d9dadc 0%, #8d8f93 18%, #2a2b2e 38%, #0b0b0b 62%)",
        }}
      >
        <div style={{ fontSize: 22, letterSpacing: 2, textTransform: "uppercase", color: "#bdbdbd" }}>Portfolio</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 120, fontWeight: 800, lineHeight: 0.9, letterSpacing: -3 }}>SATVIK PATHAK</div>
          <div style={{ fontSize: 40, marginTop: 18, color: "#cfcfcf" }}>SDE/FDE · products people play</div>
        </div>
      </div>
    ),
    size,
  );
}
