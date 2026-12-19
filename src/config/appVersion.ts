declare const __APP_VERSION__: string | undefined;
declare const __APP_BUILD_SHA__: string | undefined;
declare const __APP_BUILD_DATE__: string | undefined;

export const APP_VERSION =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : '2.4.0';

export const APP_BUILD_SHA =
  typeof __APP_BUILD_SHA__ !== 'undefined' && __APP_BUILD_SHA__ ? __APP_BUILD_SHA__ : 'local';

export const APP_BUILD_DATE =
  typeof __APP_BUILD_DATE__ !== 'undefined' && __APP_BUILD_DATE__ ? __APP_BUILD_DATE__ : '';

export const APP_VERSION_LABEL = `v${APP_VERSION}`;
export const APP_VERSION_SHORT = `v${APP_VERSION.split('.').slice(0, 2).join('.')}`;
export const APP_VERSION_DETAIL = `${APP_VERSION_LABEL} · #${APP_BUILD_SHA}${
  APP_BUILD_DATE ? ` (${APP_BUILD_DATE})` : ''
}`;
