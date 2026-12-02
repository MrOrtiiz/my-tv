/*
 * My TV på webben: streamingtjänsterna (favoriterna) som webbsidor, för TV-vyn (tv-web.js) och mobilvyn (mobil.js).
 * [id, namn, webbsida, ikon (från repots rot, '' = namnet på färgen), färg]. Id:t eller namnet matchar
 * CONFIG.defaultShelf på TV:arna. 'flik:iptv' = IPTV i My TV.
 */
window.WEBB_APPAR = [
  ['netflix', 'Netflix', 'https://www.netflix.com/browse', 'tv/icons/netflix.svg', '#E50914'],
  ['youtube', 'YouTube', 'https://www.youtube.com/', 'tv/icons/youtube.png', '#FF0033'],
  ['primevideo', 'Prime Video', 'https://www.primevideo.com/', 'tv/icons/prime.png', '#1A98FF'],
  ['disneyplus', 'Disney+', 'https://www.disneyplus.com/', '', '#1838C8'],
  ['hbomax', 'HBO Max', 'https://play.hbomax.com/', 'tv/icons/max.svg', '#6C3BE0'],
  ['appletv', 'Apple TV', 'https://tv.apple.com/', 'tv/icons/appletv.svg', '#B8BCC6'],
  ['spotify', 'Spotify', 'https://open.spotify.com/', 'tv/icons/spotify.svg', '#1DB954'],
  ['FreeMyIPTV.IPTV', 'IPTV', 'flik:iptv', 'webb/ikoner/iptv.svg', '#0C2033'],
  ['plex', 'Plex', 'https://app.plex.tv/', 'tv/icons/plex.svg', '#E5A00D'],
  ['skyshowtime', 'SkyShowtime', 'https://www.skyshowtime.com/se', '', '#1B1464'],
  ['svtplay', 'SVT Play', 'https://www.svtplay.se/', '', '#1F8F4E'],
  ['viaplay', 'Viaplay', 'https://viaplay.se/', '', '#E8175D'],
  ['sfanytime', 'SF Anytime', 'https://www.sfanytime.com/sv', '', '#C8102E'],
  ['stremio', 'Stremio', 'https://web.stremio.com/', '', '#7B5BF5'],
  ['tv4play', 'TV4 Play', 'https://www.tv4play.se/', '', '#E0001B'],
  ['twitch', 'Twitch', 'https://www.twitch.tv/', 'tv/icons/twitch.svg', '#9146FF'],
  ['crunchyroll', 'Crunchyroll', 'https://www.crunchyroll.com/', 'tv/icons/crunchyroll.svg', '#F47521']
];
