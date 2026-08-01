import { maskKey, normalizeIndex, parseKeys, selectKey } from './rotation.js';

const MODULE_NAME = 'simple_api_key_rotator';
const SETTINGS_CONTAINER_ID = 'simple_key_rotator_settings';
const LOCAL_STORAGE_KEY = `${MODULE_NAME}_settings`;
const DEFAULT_SETTINGS = Object.freeze({
  enabled: false,
  apiUrl: '',
  keysText: '',
  currentIndex: 0,
});
let settingsInitialized = false;

function readLocalSettings() {
  try {
    const value = localStorage.getItem(LOCAL_STORAGE_KEY);
    return value ? JSON.parse(value) : {};
  } catch {
    return {};
  }
}

function getSettings() {
  const { extensionSettings } = SillyTavern.getContext();
  if (!settingsInitialized) {
    extensionSettings[MODULE_NAME] = {
      ...structuredClone(DEFAULT_SETTINGS),
      ...readLocalSettings(),
      ...(extensionSettings[MODULE_NAME] ?? {}),
    };
    settingsInitialized = true;
  }

  for (const [name, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (!Object.hasOwn(extensionSettings[MODULE_NAME], name)) {
      extensionSettings[MODULE_NAME][name] = value;
    }
  }

  return extensionSettings[MODULE_NAME];
}

function saveSettings() {
  const settings = getSettings();
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    toastr.warning('浏览器本地备份失败，请使用最新版浏览器并允许站点存储');
  }
  SillyTavern.getContext().saveSettingsDebounced();
}

function normalizeApiUrl(value) {
  const trimmed = String(value ?? '').trim().replace(/\/+$/, '');
  const parsed = new URL(trimmed);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('API URL 必须以 http:// 或 https:// 开头');
  }
  return trimmed;
}

function setAuthorizationHeader(generationData, key) {
  const { yaml } = SillyTavern.libs;
  let headers = {};

  if (generationData.custom_include_headers?.trim()) {
    headers = yaml.parse(generationData.custom_include_headers);
  }

  if (!headers || typeof headers !== 'object' || Array.isArray(headers)) {
    throw new Error('酒馆的 Custom Headers 不是有效的 YAML 对象');
  }

  for (const name of Object.keys(headers)) {
    if (name.toLowerCase() === 'authorization') {
      delete headers[name];
    }
  }

  headers.Authorization = `Bearer ${key}`;
  generationData.custom_include_headers = yaml.stringify(headers).trim();
}

function updateStatus() {
  const settings = getSettings();
  const keys = parseKeys(settings.keysText);
  const index = normalizeIndex(settings.currentIndex, keys.length);
  const status = document.getElementById('simple_key_rotator_status');
  const count = document.getElementById('simple_key_rotator_count');

  if (count) {
    count.textContent = `已读取 ${keys.length} 个 Key`;
  }

  if (!status) {
    return;
  }

  if (!settings.enabled) {
    status.textContent = '状态：未启用';
    status.dataset.state = 'disabled';
    return;
  }

  if (keys.length === 0) {
    status.textContent = '状态：没有可用 Key';
    status.dataset.state = 'error';
    return;
  }

  status.textContent = `下次使用：第 ${index + 1}/${keys.length} 个（${maskKey(keys[index])}）`;
  status.dataset.state = 'ready';
}

export function simpleKeyRotatorInterceptor(generationData) {
  const settings = getSettings();
  if (!settings.enabled) {
    return;
  }

  if (generationData.chat_completion_source !== 'custom') {
    toastr.error('请先把 Chat Completion Source 设为 Custom (OpenAI-compatible)');
    throw new Error('API Key 轮询器只支持 Custom (OpenAI-compatible)');
  }

  const apiUrl = normalizeApiUrl(settings.apiUrl);
  const keys = parseKeys(settings.keysText);
  const selected = selectKey(keys, settings.currentIndex);
  if (!selected) {
    toastr.error('API Key 轮询器中没有可用 Key');
    throw new Error('API Key 列表为空');
  }

  generationData.custom_url = apiUrl;
  setAuthorizationHeader(generationData, selected.key);
  settings.currentIndex = selected.nextIndex;
  saveSettings();
  updateStatus();
  toastr.info(`本次使用第 ${selected.index + 1}/${keys.length} 个 Key`, 'API Key 轮询器', {
    timeOut: 1200,
  });
}

function registerRequestInterceptor() {
  const { eventSource, eventTypes } = SillyTavern.getContext();
  eventSource.on(eventTypes.CHAT_COMPLETION_SETTINGS_READY, simpleKeyRotatorInterceptor);
}

function renderSettings() {
  if (document.getElementById(SETTINGS_CONTAINER_ID)) {
    return;
  }

  const wrapper = document.createElement('div');
  wrapper.id = SETTINGS_CONTAINER_ID;
  wrapper.className = 'simple-key-rotator-settings';
  wrapper.innerHTML = `
    <div class="inline-drawer">
      <div class="inline-drawer-toggle inline-drawer-header">
        <b>API Key 轮询器</b>
        <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
      </div>
      <div class="inline-drawer-content">
        <label class="checkbox_label" for="simple_key_rotator_enabled">
          <input id="simple_key_rotator_enabled" type="checkbox">
          <span>启用轮询</span>
        </label>
        <label for="simple_key_rotator_url">OpenAI 兼容 API URL</label>
        <input id="simple_key_rotator_url" class="text_pole wide100p" type="url" placeholder="https://example.com/v1" autocomplete="off">
        <label for="simple_key_rotator_keys">API Key（每行一个）</label>
        <textarea id="simple_key_rotator_keys" class="text_pole wide100p" rows="7" placeholder="sk-key-1&#10;sk-key-2&#10;sk-key-3" spellcheck="false"></textarea>
        <div class="simple-key-rotator-meta">
          <span id="simple_key_rotator_count">已读取 0 个 Key</span>
          <div class="simple-key-rotator-actions">
            <button id="simple_key_rotator_save" class="menu_button" type="button">保存配置</button>
            <button id="simple_key_rotator_next" class="menu_button" type="button">手动切换下一个</button>
          </div>
        </div>
        <div id="simple_key_rotator_status" class="simple-key-rotator-status">状态：未启用</div>
        <small class="simple-key-rotator-hint">
          酒馆连接类型需选择 Chat Completion → Custom (OpenAI-compatible)。模型仍在酒馆原连接面板中选择。
        </small>
        <small class="simple-key-rotator-warning">
          注意：纯前端扩展只能把 Key 保存在酒馆扩展设置中，其他已安装扩展理论上可以读取它们。
        </small>
      </div>
    </div>`;
  document.getElementById('extensions_settings2').append(wrapper);

  const settings = getSettings();
  const enabledInput = document.getElementById('simple_key_rotator_enabled');
  const urlInput = document.getElementById('simple_key_rotator_url');
  const keysInput = document.getElementById('simple_key_rotator_keys');
  const saveButton = document.getElementById('simple_key_rotator_save');
  const nextButton = document.getElementById('simple_key_rotator_next');

  enabledInput.checked = settings.enabled;
  urlInput.value = settings.apiUrl;
  keysInput.value = settings.keysText;

  enabledInput.addEventListener('change', () => {
    settings.enabled = enabledInput.checked;
    saveSettings();
    updateStatus();
  });
  urlInput.addEventListener('input', () => {
    settings.apiUrl = urlInput.value;
    saveSettings();
  });
  keysInput.addEventListener('input', () => {
    settings.keysText = keysInput.value;
    settings.currentIndex = normalizeIndex(settings.currentIndex, parseKeys(settings.keysText).length);
    saveSettings();
    updateStatus();
  });
  saveButton.addEventListener('click', () => {
    settings.enabled = enabledInput.checked;
    settings.apiUrl = urlInput.value;
    settings.keysText = keysInput.value;
    saveSettings();
    updateStatus();
    toastr.success('轮询配置已保存');
  });
  nextButton.addEventListener('click', () => {
    const keys = parseKeys(settings.keysText);
    if (keys.length === 0) {
      toastr.warning('请先添加至少一个 Key');
      return;
    }
    settings.currentIndex = (normalizeIndex(settings.currentIndex, keys.length) + 1) % keys.length;
    saveSettings();
    updateStatus();
  });

  updateStatus();
}

jQuery(() => {
  registerRequestInterceptor();
  renderSettings();
});
