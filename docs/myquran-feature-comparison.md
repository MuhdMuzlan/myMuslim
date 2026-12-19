# What to add to myQuran after the Mushaf reader

**Start with Malay word meanings, Hafazan comparison practice and downloadable reading packs.** These help a reader understand a word, remember a difficult passage and keep reading without a signal. Keep them outside the Arabic-only page. A parent who opens the Mushaf to read aloud should never need to dismiss an explanation or a microphone request.

This is a curated comparison of published app features with the current myMuslim implementation. Availability can vary by platform and subscription. I excluded existing capabilities such as basic bookmarks, last position, repeat playback, manual word hints, local recording, daily ayah targets, lesson reviews and family juz assignments.

## Reading and understanding

| Missing or partial capability | What it could look like in myMuslim | Reference |
| --- | --- | --- |
| Malay translation | Choose Bahasa Melayu or English in Reader. Preserve the choice across visits. | [Al Quran Translation](https://apps.apple.com/my/app/al-quran-translation/id1475973021) |
| Word-by-word Malay | Tap one Arabic word to see its meaning, then return to the same line. | [Greentech Al Quran](https://gtaf.org/APPS/QURAN) |
| Individual word audio | Replay one word at a time before attempting a whole ayah. | [Greentech](https://gtaf.org/APPS/QURAN) |
| Colour-coded tajwid | Optional study overlay with a rule key and text labels for readers who cannot distinguish the colours. | [Greentech](https://gtaf.org/APPS/QURAN) |
| Arabic roots and grammar | Show the root, verb form and related occurrences for a selected word. | [Greentech](https://gtaf.org/APPS/QURAN) |
| Quran-wide keyword search | Extend the current chapter search to all 114 surahs, grouped by surah and translation. | [Greentech](https://gtaf.org/APPS/QURAN) |
| Transliteration | Offer optional Latin script for beginners in Learn. | [Al Quran Translation](https://apps.apple.com/my/app/al-quran-translation/id1475973021) |
| Alternate scripts | Add an IndoPak option for readers familiar with that print tradition. Retain separate page numbering where needed. | [Al Quran Translation](https://apps.apple.com/my/app/al-quran-translation/id1475973021) |
| Sourced tafsir and historical context | A separate study action could open named commentaries or Asbab al-Nuzul. Keep the full-page Mushaf free of commentary. | [Greentech](https://gtaf.org/APPS/QURAN) |
| Compare translations | Display a second translation for a selected verse with translator attribution. | [Greentech](https://gtaf.org/APPS/QURAN) |

## Hafazan and listening

| Missing or partial capability | What it could look like in myMuslim | Reference |
| --- | --- | --- |
| Similar-verse practice (Mutashabihat) | Compare two easily confused passages, highlight where they differ, then hide the endings for recall. Start with reviewed pairs. | [Tarteel](https://tarteel.ai/blog/untitled/) |
| Recitation-following reveal | Reveal the next words as the learner recites. Keep today's manual hints available. | [Tarteel](https://tarteel.ai/blog/what-is-the-meaning-of-tarteel/) |
| Spoken verse search | Recite a remembered phrase to locate the surah and page. Offer typed search too. | [Tarteel](https://tarteel.ai/blog/what-is-the-meaning-of-tarteel/) |
| Live mistake detection | Flag possible missed or substituted words for replay and teacher review. Avoid presenting a speech model as a tajwid examiner. | [Tarteel](https://tarteel.ai/blog/untitled/) |
| Reciter choice | Add a slow teaching recitation alongside Mishary Alafasy. Only enable timed highlighting where matching timing data exists. | [Quran Majeed](https://apps.apple.com/us/app/id365557665) |
| Download management | Choose a surah or juz for offline audio, show file size, confirm readiness and allow removal. Extend this to Mushaf pages if redistribution terms allow. | [Quran Audio listing](https://quran.com/apps) |
| Playlists | Queue a family’s favourite passages or tomorrow’s revision set. | [Quran Audio listing](https://quran.com/apps) |
| Listening Khatam | Track continuous listening separately from personal reading and memorisation. | [Quran Audio listing](https://quran.com/apps) |
| Spoken translation | Offer Arabic followed by spoken meaning in Studio, with separate controls. | [Greentech](https://gtaf.org/APPS/QURAN) |

## Personal study and family use

| Missing or partial capability | What it could look like in myMuslim | Reference |
| --- | --- | --- |
| Bookmark collections | Organise saved ayat into named sets such as “Friday”, “Dua” and “Revise with Mum”. | [Greentech](https://gtaf.org/APPS/QURAN) |
| Ayah notes | Attach a question or reflection to an ayah. Tell guests when notes are visible in their shared browser. | [Quran.com](https://quran.com/en/take-notes) |
| Selected reflection sharing | Offer a preview of one note for family discussion, with everything else kept separate. | [Quran.com and QuranReflect](https://quran.com/en/take-notes) |
| Guided reading plans | Try a seven-evening family plan with a short passage and one conversation prompt each day. Allow guests to start immediately. | [Quran.com plans](https://quran.com/it/product-updates/improved-learning-plans-experience-ramadan-plans-now-available) |
| Time-based goals | Offer “Read for five minutes” alongside the ayah count. Pause when the reader is backgrounded. | [Quranly](https://www.quranly.app/) |
| Family habit challenges | Adapt friendly competition into a shared goal, such as everyone reading on three evenings. Keep individual totals optional. | [Quranly](https://www.quranly.app/) |
| Copy or share an ayah | Preview Arabic, optional translation and reference before using the phone share sheet. | [Al Quran Translation](https://apps.apple.com/my/app/al-quran-translation/id1475973021) |

## Recommended sequence

1. **Study tools.** Start with collections and notes, then Malay translation and tap-for-meaning. Confirm text licensing, attribution and alignment with the Arabic edition before shipping.
2. **Family Hafazan.** Give a parent a reviewed pair of similar verses and a “Show difference” button. Allow a child to answer aloud without recording. Add missed pairs to the next session.
3. **Offline reading.** Start with one downloaded surah and its audio. Validate every asset before displaying “Ready offline”. Test a cold start in airplane mode and deletion on a shared phone.
4. **Voice assistance.** Evaluate Quran-specific speech recognition separately, including accuracy with Malaysian accents, consent, processing location and retention. A browser microphone permission alone does not provide these capabilities.

## Implemented in this change

The personal Mushaf uses [MP3Quran’s 604 SVG pages](https://apiquran.mp3quran.net/api/quran_pages_svg/) and a bundled page-start index from [Al Quran Cloud](https://alquran.cloud/api). No API key is required for the tested endpoints. The images load on demand and need connectivity for uncached pages. The page is a graphic. Use Reader for selectable, screen-reader-accessible text. Opening a page does not count every ayah as read or complete a family assignment.
