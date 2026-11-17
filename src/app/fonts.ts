// Geist, the app's typeface and the website's only one (owner decision
// 2026-11-15). Self-hosted from @fontsource-variable/geist, so the CSP needs no
// font host. display "optional": a slow first visit shows a size-matched
// fallback instead of re-rendering text when the font arrives, which keeps the
// largest paint early; Geist is used once cached. The Latin file is preloaded;
// Latin Extended (for example ₱) loads only when such a character is on the
// page. Next.js requires every option to be a literal. Unicode ranges are the
// @fontsource "latin" and "latin-ext" subsets.
import localFont from "next/font/local";

export const geistLatin = localFont({
  src: "../../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
  weight: "100 900",
  display: "optional",
  variable: "--font-geist-latin",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
    },
  ],
});

export const geistExtended = localFont({
  src: "../../node_modules/@fontsource-variable/geist/files/geist-latin-ext-wght-normal.woff2",
  weight: "100 900",
  display: "optional",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-geist-ext",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
    },
  ],
});

/** Classes that define the font variables, for the root element. */
export const fontVariables = [geistLatin, geistExtended].map((font) => font.variable).join(" ");
