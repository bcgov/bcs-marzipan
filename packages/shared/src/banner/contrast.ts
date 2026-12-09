import {
  relativeLuminanceFromHex,
  wcagContrastRatio,
} from '../utils/wcagContrast';

export const BANNER_CONTRAST_AA_NORMAL_TEXT = 4.5;
export const BANNER_CONTRAST_MINIMUM_BLOCK = 3;

export type BannerContrastAssessment = {
  ratio: number | null;
  meetsAa: boolean;
  belowMinimumBlock: boolean;
};

export function assessBannerContrast(
  backgroundHex: string,
  foregroundHex: string
): BannerContrastAssessment {
  const bg = relativeLuminanceFromHex(backgroundHex);
  const fg = relativeLuminanceFromHex(foregroundHex);

  if (bg === null || fg === null) {
    return {
      ratio: null,
      meetsAa: false,
      belowMinimumBlock: true,
    };
  }

  const ratio = wcagContrastRatio(bg, fg);
  return {
    ratio,
    meetsAa: ratio >= BANNER_CONTRAST_AA_NORMAL_TEXT,
    belowMinimumBlock: ratio < BANNER_CONTRAST_MINIMUM_BLOCK,
  };
}

export function bannerContrastWarning(
  backgroundHex: string,
  foregroundHex: string
): string | null {
  const assessment = assessBannerContrast(backgroundHex, foregroundHex);
  if (assessment.ratio === null) {
    return 'Enter valid background and text colours.';
  }
  if (assessment.belowMinimumBlock) {
    return 'Text contrast is too low for readable banner content.';
  }
  if (!assessment.meetsAa) {
    return 'Text contrast does not meet WCAG AA for normal text (4.5:1).';
  }
  return null;
}
