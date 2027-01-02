import { Plus_Jakarta_Sans } from "next/font/google";

/** The Studio skin's typeface. */
export const studioSans = Plus_Jakarta_Sans({
  variable: "--font-studio",
  // "optional" keeps the fallback when the font arrives late, so text never re-wraps after first paint (layout shift).
  display: "optional",
  subsets: ["latin"],
});
