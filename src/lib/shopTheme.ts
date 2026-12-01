/** Colour themes a seller can pick for their shop page. */
export const SHOP_THEMES = {
  violet: { label: 'Violet', from: '#1E1466', via: '#3A22B8', to: '#6246EA', ink: '#2E1FA0' },
  ocean: { label: 'Ocean', from: '#062A4D', via: '#0B5394', to: '#1E88E5', ink: '#0B4A85' },
  emerald: { label: 'Emerald', from: '#032E22', via: '#0A6B4C', to: '#10A36F', ink: '#075C41' },
  sunset: { label: 'Sunset', from: '#4A1206', via: '#B33A12', to: '#F07B1D', ink: '#9A3210' },
  rose: { label: 'Rose', from: '#4A0828', via: '#A3134F', to: '#E8407A', ink: '#8E1145' },
  gold: { label: 'Gold', from: '#3A2A02', via: '#8A6206', to: '#D4A015', ink: '#6E4E05' },
  midnight: { label: 'Midnight', from: '#05070F', via: '#141A2E', to: '#2B3553', ink: '#141A2E' },
} as const;

export type ShopThemeId = keyof typeof SHOP_THEMES;

export function shopTheme(id: string | null | undefined) {
  return SHOP_THEMES[(id && id in SHOP_THEMES ? id : 'violet') as ShopThemeId];
}

export function isShopTheme(id: string): id is ShopThemeId {
  return id in SHOP_THEMES;
}
