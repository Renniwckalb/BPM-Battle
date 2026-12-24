import { ThemeColors } from '../../core/config.js';

/** Couleurs de l'île (lues dans le CSS) */
export const IslandColors = {
    get soil()     { return ThemeColors.get('--island-soil', '#C0784E'); },
    get soilDark() { return ThemeColors.get('--island-soil-dark', '#8A5E4E'); },
    get rock()     { return ThemeColors.get('--island-rock', '#9C7A92'); },
    get rockDark() { return ThemeColors.get('--island-rock-dark', '#6E5466'); },
    get line()     { return ThemeColors.get('--island-line', 'rgba(52, 36, 50, 0.55)'); }
};
