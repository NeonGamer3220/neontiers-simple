export const THEME_COOKIE = 'lt_theme';
export const THEMES = [['dark', 'Sötét', 'Fekete és szürke, ez az alap.'], ['light', 'Világos', 'Világos háttér, sötét szöveg.']];
export const themeOf = (v) => (v === 'light' ? 'light' : 'dark');

export const DENSITY_COOKIE = 'lt_density';
export const DENSITIES = [['normal', 'Normál', 'Kényelmes, tágas elrendezés.'], ['compact', 'Kompakt', 'Sűrűbb táblák és kisebb kártyák, több adat egy képernyőn.']];
export const densityOf = (v) => (v === 'compact' ? 'compact' : 'normal');

export const NAV_COOKIE = 'lt_nav';
export const navOf = (v) => (v === 'closed' ? 'closed' : 'open');
