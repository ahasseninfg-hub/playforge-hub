export const PWA_INSTALL_AVAILABLE_EVENT = 'playforge:pwa-install-available';
export const PWA_INSTALLED_EVENT = 'playforge:pwa-installed';

interface InstallChoice {
  outcome: 'accepted' | 'dismissed';
  platform?: string;
}

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<InstallChoice>;
}

let deferredInstallPrompt: InstallPromptEvent | null = null;
let registrationTask: Promise<ServiceWorkerRegistration | null> | null = null;
let installListenersRegistered = false;

export function shouldRegisterPwa(production: boolean, supported: boolean): boolean {
  return production && supported;
}

export function isIosSafari(userAgent: string): boolean {
  const iosDevice = /iPad|iPhone|iPod/.test(userAgent)
    || (/Macintosh/.test(userAgent) && /Mobile\//.test(userAgent));
  return iosDevice && /Safari\//.test(userAgent) && !/(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo)/.test(userAgent);
}

export function isStandaloneDisplay(displayModeMatches: boolean, navigatorStandalone = false): boolean {
  return displayModeMatches || navigatorStandalone;
}

export function canPromptInstall(): boolean {
  return deferredInstallPrompt !== null;
}

export async function promptInstall(): Promise<InstallChoice['outcome'] | null> {
  if (!deferredInstallPrompt) return null;
  const prompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === 'accepted') window.dispatchEvent(new Event(PWA_INSTALLED_EVENT));
    return choice.outcome;
  } catch {
    return null;
  }
}

export function registerPwa(production = import.meta.env.PROD): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined'
    || !shouldRegisterPwa(production, 'serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!installListenersRegistered) {
    installListenersRegistered = true;
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      deferredInstallPrompt = event as InstallPromptEvent;
      window.dispatchEvent(new Event(PWA_INSTALL_AVAILABLE_EVENT));
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      window.dispatchEvent(new Event(PWA_INSTALLED_EVENT));
    });
  }
  if (registrationTask) return registrationTask;
  registrationTask = navigator.serviceWorker.register('/sw.js').catch(() => null);
  return registrationTask;
}