// Seasonal theme switch. Supported: "default", "christmas", "newyear"
//
// ACTIVE_THEME is the theme the LIVE website shows. It is "newyear" and must stay so until a theme is chosen on purpose.
// Other themes are loaded only in a local preview, using ?theme= (see previewLogic.js).
export const ACTIVE_THEME = "newyear";

export const THEME_IDS = ['default', 'christmas', 'newyear'];
export const THEME_LABELS = { default: 'Default Artverse', christmas: 'Christmas', newyear: 'New Year 2027' };
