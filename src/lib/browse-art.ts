/**
 * The picture of every tile on the Browse tab: a well-known title of that kind (a TMDB backdrop, about 35 KB).
 * Picked by hand, so the page doesn't show a different, unknown film every day.
 */
export const ART: Record<string, string> = {
  'movies-romance': '/nlPCdZlHtRNcF6C9hzUH4ebmV1w.jpg', // La La Land
  'movies-comedy': '/iuRVt8tFiXDPGgzavhuSa3QHRxD.jpg', // The Hangover
  'movies-drama': '/66Kn4XWhkuPkJxOJyPEx4U2CUfN.jpg', // Forrest Gump
  'movies-action': '/7I6VUdPj6tQECNHdviJkUHD2u89.jpg', // John Wick: Chapter 4
  'movies-scifi': '/fAccm71iLrz8MTZ5ite2hgWV7I4.jpg', // Dune
  'movies-thriller': '/rlay2M5QYvi6igbGcFjq8jxeusY.jpg', // Joker
  'movies-mystery': '/4HWAQu28e2yaWrtupFPGFkdNU7V.jpg', // Knives Out
  'movies-horror': '/tcheoA2nPATCm2vvXw2hVQoaEFD.jpg', // IT
  'movies-adventure': '/dF6FjTZzRTENfB4R17HDN20jLT2.jpg', // Jurassic World
  'movies-marvel': '/7RyHsO4yDXtBv1zUU3mTpHeQ0d5.jpg', // Avengers: Endgame
  'movies-fantasy': '/htmYEfH7TQgzsXHCnNXxmoYKQtL.jpg', // Harry Potter and the Prisoner of Azkaban
  'movies-war': '/2lBOQK06tltt8SQaswgb8d657Mv.jpg', // 1917
  'movies-dc': '/rvtdN5XkWAfGX6xDuPL6yYS2seK.jpg', // The Batman
  'movies-family': '/iJgNOTSBNrC90U2xyYq9ln0b35o.jpg', // Paddington 2
  'movies-yrf': '/o0nLkPesXPugGw0rB15hDhZd1DX.jpg', // Pathaan
  'movies-heist': '/ncoqdHs1poUaBqyKic9YI8ai7MP.jpg', // Ocean's Eleven
  'movies-pixar': '/g7CHF8gTLGooTbP4GznIGwaqAGL.jpg', // Coco
  'movies-dreamworks': '/59vDC1BuEQvti24OMr0ZvtAK6R1.jpg', // How to Train Your Dragon
  'movies-gems': '/fRGxZuo7jJUWQsVg9PREb98Aclp.jpg', // Whiplash
  'movies-disney': '/qLVNZFHYUR6Li64He67SWl6BHQe.jpg', // Moana
  'movies-timetravel': '/qskzmLTbarKnXDbo2HRj4NJ3vcW.jpg', // Back to the Future
  'movies-survival': '/lzMS0CI3FLQYC5EgJoWeIaEt0lm.jpg', // The Martian
  'movies-punjabi': '/xiqkR69oluHI5cC11jSYJA7L5Vu.jpg', // Carry On Jatta 3
  'movies-hindi': '/u7kuUaySqXBVAtqEl9vkTkAzHV9.jpg', // 3 Idiots
  'movies-top': '/kXfqcdQKsToO0OUXHcrrNCHDBzO.jpg', // The Shawshank Redemption
  'movies-korean': '/hiKmpZMGZsrkA3cdce8a7Dpos1j.jpg', // Parasite
  'movies-spanish': '/6G6nqSW9S7EHA9HrYl0Z8uo2H7f.jpg', // Pan's Labyrinth
  'movies-crime': '/tSPT36ZKlP2WVHJLM4cQPLSzv3b.jpg', // The Godfather
  'movies-animation': '/kVd3a9YeLGkoeR50jGEXM6EqseS.jpg', // Spider-Man: Across the Spider-Verse
  'movies-docs': '/z2uuQasY4gQJ8VDAFki746JWeQJ.jpg', // Free Solo
  'movies-a24': '/fIwiFha3WPu5nHkBeMQ4GzEk0Hv.jpg', // Everything Everywhere All at Once
  'movies-true': '/neeNHeXjMF5fXoCJRsOmkNGC7q.jpg', // Oppenheimer
  'movies-short': '/8AqWECiUHnz1Crj69uB9vhiK9Le.jpg', // Toy Story
  'movies-south': '/i0Y0wP8H6SRgjr6QmuwbtQbS24D.jpg', // RRR
  'movies-french': '/q6OGlZ1KMEb14AC8KbPCxyNOal6.jpg', // The Intouchables
  'movies-history': '/hND7xAaxxBgaIspp9iMsaEXOSTz.jpg', // Gladiator
  'series-crime': '/tsRy63Mu5cu8etL1X7ZLyf7UP1M.jpg', // Breaking Bad
  'series-mystery': '/8rvLEmdI4gLrMO1rLqbNdnNcPFE.jpg', // Sherlock
  'series-drama': '/8VXhcrl5z2I1zEU9X3pkkNrZlD.jpg', // The Crown
  'series-comedy': '/l0qVZIpXtIo7km9u5Yqh0nKPOr5.jpg', // Friends
  'series-reality': '/kxb02OCWt9VYMvVeoY7dNhSNFT2.jpg', // MasterChef
  'series-docs': '/rsQDFOcMvmX93MNot0bwLaRi9hK.jpg', // Planet Earth
  'series-action': '/9zcbqSxdsRMZWHYtyCd1nXPr2xq.jpg', // The Mandalorian
  'series-apple': '/ixgFmf1X59PUZam2qbAfskx2gQr.jpg', // Severance
  'series-war': '/13kblIK8DnxMurcRDkeyy2sGR7v.jpg', // Vikings
  'series-hbo': '/zZqpAXxVSBtxV9qPBcscfXBcL2w.jpg', // Game of Thrones
  'series-mini': '/900tHlUYUkp7Ol04XFSoAaEIXcT.jpg', // Chernobyl
  'series-netflix': '/2meX1nMdScFOoV4370rqHWKmXhY.jpg', // Squid Game
  'series-top': '/og2jKploGHYnCz68vV1nRSEE0xV.jpg', // Better Call Saul
  'series-toons': '/iFOkrSrJRwE27PwbyQeYLlMJXzw.jpg', // Rick and Morty
  'series-disney': '/q3jHCb4dMfYF6ojikKuHd6LscxC.jpg', // Loki
  'series-spanish': '/xGexTKCJDkl12dTW4YCBDXWb1AD.jpg', // Money Heist
  'series-korean': '/3yEHM2HT2vrUtO93YzTJNgEfiZG.jpg', // Crash Landing on You
  'series-western': '/ynSOcgDLZfdLCZfRSYZGiTgYJVo.jpg', // Yellowstone
  'series-hindi': '/n5iWhlELwAXEeBqBpJa2cVtrCKS.jpg', // Mirzapur
  'series-scifi': '/9P4IIMYY3HifqeruZq0ZZ9g7YUi.jpg', // Stranger Things
  'series-british': '/dzq83RHwQcnP6WGJ6YkenIqeaa5.jpg', // Peaky Blinders
  'series-family': '/xUB3xFMgsHgPmdWnUWkHTJ03vHa.jpg', // Avatar: The Last Airbender
  'series-prime': '/bq28ajZaoMyzEIm6REelqyqtEDZ.jpg', // The Boys
  'series-truecrime': '/i0bVPXHdvLQzE1Ld8dDwbCj1kOW.jpg', // Making a Murderer
  'series-gems': '/7yKtaRij2giAj0s09F6gmB8XIje.jpg', // The Expanse
  'series-turkish': '/xTwCPMFshsjtA0firQMe3GapQz9.jpg', // Resurrection: Ertugrul
  'series-animation': '/5cvnxEHT3e39DvT6ARw4GNCFrB0.jpg', // Arcane
  'series-japanese': '/QZaPkNUvhdcKONuO2fXuqtcQRo.jpg', // Alice in Borderland
  'anime-action': '/gmECX1DvFgdUPjtio2zaL8BPYPu.jpg', // JUJUTSU KAISEN
  'anime-romance': '/dJ8yrSokdTMnhKJw06MllSfCegb.jpg', // Kaguya-sama: Love Is War
  'anime-comedy': '/lysUnU6V0VfcthDbviuVlIqgHOR.jpg', // SPY x FAMILY
  'anime-drama': '/2e2AEk7Jmn8CztM62hoUyEEWw0B.jpg', // Violet Evergarden
  'anime-sports': '/zr1MDQCPVB5uJEHxiO6Tukn4OjH.jpg', // Haikyu!!
  'anime-fantasy': '/rBOnrVlck7BIlGeWVlzYiZeg4l2.jpg', // Frieren: Beyond Journey's End
  'anime-isekai': '/4n254E5RVKprQbJNV86Kr5WuZaI.jpg', // Mushoku Tensei: Jobless Reincarnation
  'anime-thriller': '/z8IPicmEKXUO4I2UDdMEqw7RqOE.jpg', // Death Note
  'anime-scifi': '/36Ech63X2KU8JUXIBAo167kIC2k.jpg', // Steins;Gate
  'anime-cyberpunk': '/bknKZO7DWVYKeByuJMnGI46PFZg.jpg', // Cyberpunk: Edgerunners
  'anime-mystery': '/gffVOVZ2Y9cmVIZ26Gt9ByMGCYH.jpg', // The Apothecary Diaries
  'anime-horror': '/jnwRlthXIgJB75Mt9GEl93Dczki.jpg', // Tokyo Ghoul
  'anime-mecha': '/5hS2OIuZSKGkR8R5l3bY5zh04Ce.jpg', // Code Geass: Lelouch of the Rebellion
  'anime-martial': '/qbxoEhlxNcyr7GjG2SXTShWn32m.jpg', // BAKI
  'anime-slice': '/riRJGnbb18zVBEXpov8GJKnBczj.jpg', // BOCCHI THE ROCK!
  'anime-long': '/2rmK7mnchw9Xr3XdiTFSxTTLXqv.jpg', // One Piece
  'anime-vampire': '/PZEdudP5M4FBz5cPoQ4rHCejLj.jpg', // Hellsing Ultimate
  'anime-magic': '/uyGH4YtKi7iSyAxKWLFdQWc7oXT.jpg', // Puella Magi Madoka Magica
  'anime-detective': '/z67lpMtm8YGykJO4p89meuNMvj8.jpg', // Detective Conan
  'anime-school': '/3ILMlmC30QUnYkY3XEBOyJ82Dqu.jpg', // My Hero Academia
  'anime-psychological': '/6T19aRp9zLMghZo1dTEwoNyreNZ.jpg', // Monster
  'anime-airing': '/nTvM4mhqNlHIvUkI1gVnW6XP7GG.jpg', // Demon Slayer: Kimetsu no Yaiba
  'anime-calm': '/cm3lmKnEAYLs2eJmn4AcFIu18X4.jpg', // Laid-Back Camp
  'anime-gems': '/8ysRHGV3URjOJT7u7NkZiFjvObk.jpg', // Mushi-Shi
  'anime-films': '/mMtUybQ6hL24FXo0F3Z4j2KG7kZ.jpg', // Your Name.
  'anime-music': '/x6jWDL4H9TaBLGEvyej0qKiirBU.jpg', // Your Lie in April
  'anime-ona': '/oz3LT9glLNWpSQACnWlIYoSZA5M.jpg', // PLUTO
  'anime-ova': '/9Sz85jzgFAt2NUWV6e9AfJUSRkM.jpg', // Black Lagoon
  'anime-adventure': '/bFKKyCI89Xq98Gul8cGox8K3sZa.jpg', // Hunter x Hunter
  'anime-supernatural': '/kP5duNJEbTfXpBs6CITsaZ88pQi.jpg', // Mob Psycho 100
  'anime-samurai': '/xV0Xro8G20SgxYfGrXun26k7eVp.jpg', // Rurouni Kenshin
  'anime-ruins': '/lN13BPAEnc5iXmoxxBQHOZ1ScfZ.jpg', // Dr. STONE
  'anime-short': '/rRGnjRCHdDl3m3oCVSvo5z2E5c5.jpg', // ERASED
  'anime-time': '/7ZruEnSnHD6Jx5mF0hBt1E306Vt.jpg', // Re:ZERO -Starting Life in Another World-
  'anime-top': '/2UG177tWHy7xRmMKWJHB7nAUmKd.jpg', // Fullmetal Alchemist: Brotherhood
  'anime-donghua': '/w3agwUSMpJ4X9t1jGrDtqqRPjDQ.jpg', // LINK CLICK
  'anime-tv': '/z0YhJvomqedHF85bplUJEotkN5l.jpg', // Naruto Shippūden
};
