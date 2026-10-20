// Figtree, the website's only typeface (owner decision 2026-10-18; the mobile
// app keeps its own fonts). display "optional": a slow first visit shows a
// size-matched fallback instead of re-rendering text when the font arrives,
// which keeps the largest paint early; Figtree is used once cached. The Latin
// file is preloaded; Latin Extended (for example ₱) loads only when such a
// character is on the page. Next.js requires every option to be a literal.
// Unicode ranges are the @fontsource "latin" and "latin-ext" subsets.
import localFont from "next/font/local";

export const figtreeLatin = localFont({
  src: "../../node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2",
  weight: "300 900",
  display: "optional",
  variable: "--font-figtree-latin",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
    },
  ],
});

export const figtreeExtended = localFont({
  src: "../../node_modules/@fontsource-variable/figtree/files/figtree-latin-ext-wght-normal.woff2",
  weight: "300 900",
  display: "optional",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-figtree-ext",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
    },
  ],
});

/** Classes that define the font variables, for the root element. */
export const fontVariables = [figtreeLatin, figtreeExtended].map((font) => font.variable).join(" ");
