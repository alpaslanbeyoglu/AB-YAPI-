import React from 'react';

export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return React.lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      console.warn('Sekme modülü yüklenirken ağ gecikmesi, tekrar deneniyor...', err);
      await new Promise((res) => setTimeout(res, 1200));
      return await factory();
    }
  });
}
