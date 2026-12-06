# Tunisian pagination for Irtaki

**Reference:** Qālūn, Tunisian print pagination (604 pages), with the existing
Irtaki **Madani-last 6,214-ayah numbering**. Ayoub explicitly rejected changing
verse numbering or substituting King Fahd Complex pagination.

The application stores no verse text or page images. The factual page layout
is encoded as `[first Madani ordinal, consecutive ayah word counts]` in
`src/modules/progress/domain/tunisian-pages.data.ts`.

## Sources and reproducibility

- [Quran for Android Qālūn page starts (v2.8.0)](https://github.com/quran/quran_android/blob/4146e1df302a2fb5624bc4691ac2aba9cc22d725/app/src/qaloon/java/com/quran/labs/androidquran/data/QuranData.java),
  `PAGE_AYAH_START`, SHA-256 `f917793e09a1939d6d40e0643e90f33bab603f12663c80c4e3fe52b65febe1dc`.
- [Base page surah starts](https://github.com/quran/quran_android/blob/4146e1df302a2fb5624bc4691ac2aba9cc22d725/app/src/main/java/com/quran/labs/androidquran/data/BaseQuranData.java),
  `PAGE_SURA_START`, SHA-256 `8fe5f9e5f0667f28fd373d1f22b01ae145e0c2f9dab61a897bb15741a55ef1c0`.
- [Quran for Android source acknowledgement](https://github.com/quran/quran_android/blob/main/app/src/main/res/values/strings.xml)
  identifies Tunisian publisher Nous Memes Editions Et Diffusion for Qaloon images.
- [Quran.ws Quran Text word index](https://github.com/quran-ws/quran-text/blob/93be069c9134a547824862e6f4ec66a8aeeab95d/data/word-index.csv),
  SHA-256 `5a9f19a02a2c3490a136b3cd9338d00e54a6052c29aab0c338593b7a666362de`.
  The word alignment cross-references Kufan and Madani/Qālūn numbering.

Read each original page's first `(surah, Kufan ayah)` and locate that ayah's
first shared word in the word index. Assign consecutive words to those
604 page intervals. For each page, count words belonging to each numbered
Qālūn ayah, using the existing `surahs.ordinal_offset + ayah_qalun`; exclude
unnumbered basmala and absent Qālūn word forms. The result covers exactly
ordinals 1–6214 and all 604 pages. Four ayahs cross a printed page boundary
because the verse-break systems differ; both page contributions are retained.
Word share of a printed page is used only as an **approximation** of partial
page length, so half-page suggestions and division can respect whole ayahs.
The existing surah and hizb reference tables remain unchanged.

## Verification

Ayoub checked the physical mushaf's page starts on 2026-12-06:

| Printed page | Verified first text location | Madani reference |
|---|---|---|
| 123 | Al-Ma'idah, Kufan 90 | 5:92 |
| 586 | At-Takwir, first ayah | 81:1 |

These are spot checks, not individual human verification of all 604 pages.
The domain test verifies coverage and the two checked positions; the source
layout is otherwise retained verbatim by the conversion.
