type MiniApp = {
  ready: () => void;
  expand: () => void;
  isVersionAtLeast?: (version: string) => boolean;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  platform?: string;
  showScanQrPopup?: (params: { text: string }, callback: (value: string) => boolean) => void;
  closeScanQrPopup?: () => void;
};

type TelegramWindow = Window & { Telegram?: { WebApp?: MiniApp }; TelegramWebviewProxy?: unknown };

export function openTelegramQrScanner(read: (value: string) => void) {
  const app = (window as TelegramWindow).Telegram?.WebApp;
  if (!app?.showScanQrPopup || !app.isVersionAtLeast?.('6.4') ||
      !['android', 'android_x', 'ios'].includes(app.platform ?? '')) return undefined;

  let active = true;
  try {
    app.showScanQrPopup({ text: 'Наведите камеру на QR-код ребёнка.' }, value => {
      if (active) {
        active = false;
        read(value);
      }
      return true;
    });
  } catch {
    active = false;
    return undefined;
  }
  return () => {
    if (!active) return;
    active = false;
    app.closeScanQrPopup?.();
  };
}

export function openTelegramMiniApp() {
  const telegram = window as TelegramWindow;
  const launch = new URLSearchParams(location.hash.slice(1));
  if (!telegram.TelegramWebviewProxy && !launch.has('tgWebAppVersion') && !launch.has('tgWebAppData')) return;

  const start = () => {
    const app = telegram.Telegram?.WebApp;
    if (!app) return;
    if (app.isVersionAtLeast?.('6.9')) {
      const color = __PLATFORM__ ? '#f5f6ef' : '#e9f1f8';
      app.setHeaderColor?.(color);
      app.setBackgroundColor?.(color);
    }
    app.expand();
    app.ready();
  };

  if (telegram.Telegram?.WebApp) {
    start();
    return;
  }
  const sdk = document.createElement('script');
  sdk.src = 'https://telegram.org/js/telegram-web-app.js';
  sdk.addEventListener('load', start, { once: true });
  document.head.append(sdk);
}
