// The parts of the extension API this extension uses, so that no type package is needed.

declare namespace chrome {
  interface ChromeEvent<T extends (...args: never[]) => unknown> {
    addListener(callback: T): void;
  }

  namespace action {
    function setBadgeText(details: { text: string }): Promise<void>;
    function setBadgeBackgroundColor(details: { color: string }): Promise<void>;
    function setBadgeTextColor(details: { color: string }): Promise<void>;
    function setTitle(details: { title: string }): Promise<void>;
    function openPopup(): Promise<void>;
  }

  namespace alarms {
    interface Alarm {
      readonly name: string;
    }
    function create(name: string, info: { periodInMinutes?: number; delayInMinutes?: number }): Promise<void>;
    function clear(name: string): Promise<boolean>;
    function get(name: string): Promise<Alarm | undefined>;
    const onAlarm: ChromeEvent<(alarm: Alarm) => void>;
  }

  namespace i18n {
    function getUILanguage(): string;
  }

  interface NotificationOptions {
    type: "basic";
    iconUrl: string;
    title: string;
    message: string;
    contextMessage?: string;
    priority?: number;
  }
  interface NotificationsApi {
    create(id: string, options: NotificationOptions): Promise<string>;
    clear(id: string): Promise<boolean>;
    readonly onClicked: ChromeEvent<(id: string) => void>;
  }
  /** An optional permission: the browser only provides the API while it is granted. */
  const notifications: NotificationsApi | undefined;

  interface OffscreenApi {
    createDocument(parameters: { url: string; reasons: string[]; justification: string }): Promise<void>;
  }
  /** Only in Chrome and Edge; Firefox plays sounds in its background page. */
  const offscreen: OffscreenApi | undefined;

  namespace permissions {
    interface Permissions {
      origins?: string[];
      permissions?: string[];
    }
    function contains(permissions: Permissions): Promise<boolean>;
    function request(permissions: Permissions): Promise<boolean>;
    function remove(permissions: Permissions): Promise<boolean>;
    const onAdded: ChromeEvent<(permissions: Permissions) => void>;
    const onRemoved: ChromeEvent<(permissions: Permissions) => void>;
  }

  namespace runtime {
    interface Manifest {
      readonly version: string;
      readonly homepage_url?: string;
    }
    interface InstalledDetails {
      readonly reason: "install" | "update" | "chrome_update" | "shared_module_update";
    }
    interface MessageSender {
      readonly id?: string;
    }
    function getURL(path: string): string;
    function getManifest(): Manifest;
    function openOptionsPage(): Promise<void>;
    function sendMessage(message: unknown): Promise<unknown>;
    function getContexts(filter: { contextTypes: string[] }): Promise<unknown[]>;
    const onInstalled: ChromeEvent<(details: InstalledDetails) => void>;
    const onStartup: ChromeEvent<() => void>;
    const onMessage: ChromeEvent<(message: unknown, sender: MessageSender, sendResponse: (response: unknown) => void) => boolean | undefined>;
  }

  namespace storage {
    interface StorageChange {
      readonly oldValue?: unknown;
      readonly newValue?: unknown;
    }
    interface StorageArea {
      get(keys: string | string[]): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
      remove(keys: string | string[]): Promise<void>;
    }
    const local: StorageArea;
    const session: StorageArea;
    const onChanged: ChromeEvent<(changes: Record<string, StorageChange>, areaName: string) => void>;
  }

  namespace tabs {
    function create(properties: { url: string }): Promise<unknown>;
  }
}
