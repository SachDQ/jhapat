# Jhapat (झपट): the Nepali party song game

**Play free at [jhapat.live](https://jhapat.live/)** · [How to play](https://jhapat.live/how-to-play/) · [नेपालीमा](https://jhapat.live/ne/) · [Every song](https://jhapat.live/songs/) · [Tips](https://jhapat.live/tips/) · [Press kit](https://jhapat.live/press/)

Jhapat is a free party game for Nepali songs. Put a few everyday things on a table (a flower for *phool*, a bottle of water for *paani*, a heart drawn on paper for *maya*), open jhapat.live on a phone and press Start. A Nepali song begins 7 to 10 seconds before one of those words is sung, and whoever grabs the right thing first wins the round. No sign-up, no app to install and no scores to keep: the room referees.

- Over 1,300 Nepali songs by nearly 400 artists, from Narayan Gopal and Nepathya to Sajjan Raj Vaidya and Sushant KC, with rounds by playlist or by artist.
- 38 words to play with, each shown in English letters and in Devanagari, with a prop for each that every home has.
- Works on any phone or laptop, or on a TV with phones as remotes. Bring your own YouTube or Spotify playlist and the songs Jhapat knows join in.
- Made for house parties, birthdays, picnics and family get-togethers, in Nepal and abroad.
- *Jhapat* (झपट) is Nepali for a quick snatch. It isn't Jhyap (Dhumbal), the Nepali card game.

**नेपालीमा:** झपट नेपाली गीतको निःशुल्क पार्टी गेम हो। टेबलमा फूल, पानीको बोतल, कागजमा कोरेको मुटु जस्ता सामान राख्नुहोस्, फोनमा jhapat.live खोल्नुहोस् र Start थिच्नुहोस्। सामानको नाम गाइनुभन्दा ७ देखि १० सेकेन्डअघि नेपाली गीत बज्छ, जसले पहिले झपट्छ उसैको जित।

Made in Melbourne by Shishir Acharya ([@shishiracharya6](https://www.tiktok.com/@shishiracharya6)) and Sachin Kafle ([@el_sachin0](https://www.tiktok.com/@el_sachin0)), after Suju's ([@suzupah](https://www.tiktok.com/@suzupah)) TikTok party round.

## How it's built

A single-page player (`index.html`, no build step) plays YouTube through the IFrame API. Songs, timed lyrics (from [LRCLIB](https://lrclib.net)), YouTube uploads and word tags live in a Supabase database (`db/schema.sql`), tagged in the studio at [jhapat.live/studio](https://jhapat.live/studio/) (editors only). An hourly workflow keeps a copy of the song catalog on the `catalog` branch for first visits; a weekly one checks that every upload still plays outside YouTube. `npm run seo` rebuilds the song page, `llms-full.txt`, the FAQ data and the sitemap from the catalog. `npm test` runs the checks.
