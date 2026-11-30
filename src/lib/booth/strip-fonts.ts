import {
  Anton,
  Archivo_Black,
  Bebas_Neue,
  Bricolage_Grotesque,
  Caveat,
  DM_Serif_Display,
  Fraunces,
  Instrument_Serif,
  Outfit,
  Pacifico,
  Playfair_Display,
  Space_Grotesk,
  Space_Mono,
  Syne,
} from "next/font/google"

/**
 * Font dekorasi strip. Semuanya di-self-host lewat next/font, jadi angka yang
 * tampil di kanvas ekspor sama dengan yang terlihat di pratinjau.
 */
const grotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["700"],
  display: "swap",
  variable: "--font-strip-grotesk",
})
const condensed = Bebas_Neue({
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
  variable: "--font-strip-condensed",
})
const serif = Playfair_Display({
  subsets: ["latin"],
  weight: ["700"],
  display: "swap",
  variable: "--font-strip-serif",
})
const editorial = Fraunces({
  subsets: ["latin"],
  weight: ["700"],
  display: "swap",
  variable: "--font-strip-editorial",
})
const script = Caveat({
  subsets: ["latin"],
  weight: ["700"],
  display: "swap",
  variable: "--font-strip-script",
})
const mono = Space_Mono({
  subsets: ["latin"],
  weight: ["700"],
  display: "swap",
  variable: "--font-strip-mono",
})

/* Tambahan: font yang paling sering dipakai desainer untuk poster, feed, dan
 * photostrip — geometris, editorial, sampai tulisan tangan yang playful. */
/* Font tambahan tidak di-preload: baru diunduh saat pemilih font dirender,
 * supaya halaman booth tidak menarik belasan berkas font sekaligus. */
const outfit = Outfit({
  subsets: ["latin"],
  weight: ["700"],
  display: "swap",
  variable: "--font-strip-outfit",
  preload: false,
})
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["700"],
  display: "swap",
  variable: "--font-strip-bricolage",
  preload: false,
})
const syne = Syne({
  subsets: ["latin"],
  weight: ["700"],
  display: "swap",
  variable: "--font-strip-syne",
  preload: false,
})
const archivo = Archivo_Black({
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
  variable: "--font-strip-archivo",
  preload: false,
})
const anton = Anton({
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
  variable: "--font-strip-anton",
  preload: false,
})
const dmSerif = DM_Serif_Display({
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
  variable: "--font-strip-dm-serif",
  preload: false,
})
const instrument = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
  variable: "--font-strip-instrument",
  preload: false,
})
const pacifico = Pacifico({
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
  variable: "--font-strip-pacifico",
  preload: false,
})

export type StripFont =
  | "display"
  | "grotesk"
  | "condensed"
  | "serif"
  | "editorial"
  | "script"
  | "mono"
  | "outfit"
  | "bricolage"
  | "syne"
  | "archivo"
  | "anton"
  | "dm-serif"
  | "instrument"
  | "pacifico"

export type StripFontGroup = "sans" | "display" | "serif" | "script" | "mono"

export type StripFontOption = {
  value: StripFont
  label: string
  /** Nada font, dipakai sebagai keterangan kecil di pemilih. */
  note: string
  /** Font stack untuk CSS sekaligus kanvas. */
  family: string
  weight: number
  group: StripFontGroup
}

export const STRIP_FONT_GROUPS: { value: StripFontGroup; label: string }[] = [
  { value: "sans", label: "Sans" },
  { value: "display", label: "Poster" },
  { value: "serif", label: "Serif" },
  { value: "script", label: "Tulisan" },
  { value: "mono", label: "Mono" },
]

export const STRIP_FONTS: StripFontOption[] = [
  {
    value: "display",
    label: "Poppins",
    note: "Bulat & ramah",
    family: "var(--font-sans), system-ui, sans-serif",
    weight: 700,
    group: "sans",
  },
  {
    value: "outfit",
    label: "Outfit",
    note: "Geometris modern",
    family: outfit.style.fontFamily,
    weight: 700,
    group: "sans",
  },
  {
    value: "grotesk",
    label: "Grotesk",
    note: "Modern & tegas",
    family: grotesk.style.fontFamily,
    weight: 700,
    group: "sans",
  },
  {
    value: "bricolage",
    label: "Bricolage",
    note: "Ekspresif & segar",
    family: bricolage.style.fontFamily,
    weight: 700,
    group: "sans",
  },
  {
    value: "syne",
    label: "Syne",
    note: "Artsy & unik",
    family: syne.style.fontFamily,
    weight: 700,
    group: "sans",
  },
  {
    value: "condensed",
    label: "Bebas",
    note: "Padat & poster",
    family: condensed.style.fontFamily,
    weight: 400,
    group: "display",
  },
  {
    value: "anton",
    label: "Anton",
    note: "Tegas & tebal",
    family: anton.style.fontFamily,
    weight: 400,
    group: "display",
  },
  {
    value: "archivo",
    label: "Archivo",
    note: "Bold & berani",
    family: archivo.style.fontFamily,
    weight: 400,
    group: "display",
  },
  {
    value: "serif",
    label: "Playfair",
    note: "Klasik & elegan",
    family: serif.style.fontFamily,
    weight: 700,
    group: "serif",
  },
  {
    value: "editorial",
    label: "Fraunces",
    note: "Retro hangat",
    family: editorial.style.fontFamily,
    weight: 700,
    group: "serif",
  },
  {
    value: "dm-serif",
    label: "DM Serif",
    note: "Editorial mewah",
    family: dmSerif.style.fontFamily,
    weight: 400,
    group: "serif",
  },
  {
    value: "instrument",
    label: "Instrument",
    note: "Ramping & modern",
    family: instrument.style.fontFamily,
    weight: 400,
    group: "serif",
  },
  {
    value: "script",
    label: "Caveat",
    note: "Tulisan tangan",
    family: script.style.fontFamily,
    weight: 700,
    group: "script",
  },
  {
    value: "pacifico",
    label: "Pacifico",
    note: "Ceria & santai",
    family: pacifico.style.fontFamily,
    weight: 400,
    group: "script",
  },
  {
    value: "mono",
    label: "Mono",
    note: "Rapi & teknis",
    family: mono.style.fontFamily,
    weight: 700,
    group: "mono",
  },
]

/** Kelas variabel untuk memastikan seluruh @font-face ikut dimuat. */
export const STRIP_FONT_VARIABLES = [
  grotesk.variable,
  condensed.variable,
  serif.variable,
  editorial.variable,
  script.variable,
  mono.variable,
  outfit.variable,
  bricolage.variable,
  syne.variable,
  archivo.variable,
  anton.variable,
  dmSerif.variable,
  instrument.variable,
  pacifico.variable,
].join(" ")

const FALLBACK_FONT = STRIP_FONTS[0]

export function stripFontOption(font: StripFont | undefined): StripFontOption {
  return STRIP_FONTS.find((option) => option.value === font) ?? FALLBACK_FONT
}

export function stripFontFamily(font: StripFont | undefined): string {
  return stripFontOption(font).family
}

export function stripFontWeight(font: StripFont | undefined): number {
  return stripFontOption(font).weight
}
