type MiniApp = {
  ready: () => void;
  expand: () => void;
  isVersionAtLeast?: (version: string) => boolean;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
};

type TelegramWindow = Window & { Telegram?: { WebApp?: MiniApp }; TelegramWebviewProxy?: unknown };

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
