import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nova Academy",
    short_name: "Nova",
    description: "Học lập trình có lộ trình và phương pháp rõ ràng.",
    start_url: "/",
    display: "standalone",
    background_color: "#fffffe",
    theme_color: "#272343",
    lang: "vi",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
