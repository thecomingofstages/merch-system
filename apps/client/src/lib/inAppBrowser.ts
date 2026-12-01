/**
 * In-app browsers (Instagram, Facebook, LINE, TikTok) where Google sign-in fails: Google blocks
 * embedded browsers (origin_mismatch, a white page after signing in). There the checkout offers
 * only the details typed by hand (D23).
 */
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|\bLine\/|musical_ly|BytedanceWebview|TikTok/;

export const isInAppBrowser = (userAgent: string) => IN_APP.test(userAgent);
