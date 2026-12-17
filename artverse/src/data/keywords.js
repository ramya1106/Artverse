// The keyword groups shown as chips in the upload form. Keep the names the same as KEYWORD_GROUPS in
// backend/keywords.js, which also knows other names for them (for example "Tony Stark" for Iron Man) so
// search can find them. The admin can also type their own keywords, these are only suggestions.
export const KEYWORD_GROUPS = [
  { name: 'Anime',       keywords: ['Naruto', 'Attack on Titan', 'Black Clover', 'Demon Slayer', 'One Piece', 'Jujutsu Kaisen'] },
  { name: 'Cartoons',    keywords: ['Ben 10', 'Cars', 'McQueen', 'Tom and Jerry'] },
  { name: 'Marvel / DC', keywords: ['Iron Man', 'Avengers', 'Batman', 'Spider-Man', 'Superman'] },
  { name: 'Gaming',      keywords: ['Minecraft', 'GTA', 'Valorant'] },
  { name: 'Aesthetic',   keywords: ['Dark', 'Minimal', 'Neon', 'Nature', 'Abstract'] },
  { name: 'General',     keywords: ['4K', 'AMOLED', 'Mobile Wallpaper', 'Desktop Wallpaper'] },
];

// Same limits as the backend checks
export const MAX_KEYWORDS = 30;
export const MAX_KEYWORD_LENGTH = 40;
export const MAX_TITLE_LENGTH = 100;
