import { maskKey, normalizeIndex, parseKeys, selectKey } from './rotation.js';

const MODULE_NAME = 'simple_api_key_rotator';
const SETTINGS_CONTAINER_ID = 'simple_key_rotator_settings';
const LOCAL_STORAGE_KEY = `${MODULE_NAME}_settings`;
const DEFAULT_SETTINGS = Object.freeze({
  enabled: false,
  activeProfileId: '',
  profiles: [],
});
let settingsInitialized = false;

function createProfile(name, values = {}) {
  return {
    id: `profile_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name,
    apiUrl: '',
    keysText: '',
    currentIndex: 0,
    ...values,
  };
}

function readLocalSettings() {
  try {
    const value = localStorage.getItem(LOCAL_STORAGE_KEY);
    return value ? JSON.parse(value) : {};
  } catch {
    return {};
  }
}

function normalizeStoredSettings(storedSettings) {
  const stored = storedSettings && typeof storedSettings === 'object' ? storedSettings : {};
  let profiles = Array.isArray(stored.profiles)
    ? stored.profiles
        .filter((profile) => profile && typeof profile === 'object')
        .map((profile, index) => ({
          id: String(profile.id || `profile_${Date.now()}_${index}`),
          name: String(profile.name || `线路 ${index + 1}`),
          apiUrl: String(profile.apiUrl || ''),
          keysText: String(profile.keysText || ''),
          currentIndex: Number.isInteger(profile.currentIndex) ? profile.currentIndex : 0,
        }))
    : [];

  if (profiles.length === 0) {
    profiles = [
      createProfile('线路 1', {
        apiUrl: String(stored.apiUrl || ''),
        keysText: String(stored.keysText || ''),
        currentIndex: Number.isInteger(stored.currentIndex) ? stored.currentIndex : 0,
      }),
    ];
  }

  const activeProfileId = profiles.some((profile) => profile.id === stored.activeProfileId)
    ? stored.activeProfileId
    : profiles[0].id;

  return {
    ...structuredClone(DEFAULT_SETTINGS),
    enabled: Boolean(stored.enabled),
    activeProfileId,
    profiles,
  };
}

function getSettings() {
  const { extensionSettings } = SillyTavern.getContext();
  if (!settingsInitialized) {
    extensionSettings[MODULE_NAME] = normalizeStoredSettings({
      ...readLocalSettings(),
      ...(extensionSettings[MODULE_NAME] ?? {}),
    });
    settingsInitialized = true;
  }

  return extensionSettings[MODULE_NAME];
}

function getActiveProfile() {
  const settings = getSettings();
  return settings.profiles.find((profile) => profile.id === settings.activeProfileId) ?? settings.profiles[0];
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
  const profile = getActiveProfile();
  const keys = parseKeys(profile.keysText);
  const index = normalizeIndex(profile.currentIndex, keys.length);
  const status = document.getElementById('simple_key_rotator_status');
  const count = document.getElementById('simple_key_rotator_count');

  if (count) {
    count.textContent = `当前线路已读取 ${keys.length} 个 Key`;
  }

  if (!status) {
    return;
  }

  if (!settings.enabled) {
    status.textContent = `状态：未启用（${profile.name || '未命名线路'}）`;
    status.dataset.state = 'disabled';
    return;
  }

  if (keys.length === 0) {
    status.textContent = `状态：${profile.name || '当前线路'}没有可用 Key`;
    status.dataset.state = 'error';
    return;
  }

  status.textContent = `${profile.name || '当前线路'}下次使用：第 ${index + 1}/${keys.length} 个（${maskKey(keys[index])}）`;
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

  const profile = getActiveProfile();
  const apiUrl = normalizeApiUrl(profile.apiUrl);
  const keys = parseKeys(profile.keysText);
  const selected = selectKey(keys, profile.currentIndex);
  if (!selected) {
    toastr.error(`${profile.name || '当前线路'}中没有可用 Key`);
    throw new Error('当前线路的 API Key 列表为空');
  }

  generationData.custom_url = apiUrl;
  setAuthorizationHeader(generationData, selected.key);
  profile.currentIndex = selected.nextIndex;
  saveSettings();
  updateStatus();
  toastr.info(`${profile.name || '当前线路'}：第 ${selected.index + 1}/${keys.length} 个 Key`, 'API Key 轮询器', {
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
        <label for="simple_key_rotator_profile">当前线路</label>
        <div class="simple-key-rotator-profile-row">
          <select id="simple_key_rotator_profile" class="text_pole"></select>
          <button id="simple_key_rotator_add_profile" class="menu_button" type="button">新增线路</button>
          <button id="simple_key_rotator_delete_profile" class="menu_button" type="button">删除线路</button>
        </div>
        <label for="simple_key_rotator_profile_name">线路名称</label>
        <input id="simple_key_rotator_profile_name" class="text_pole wide100p" type="text" placeholder="例如：主线路">
        <label for="simple_key_rotator_url">该线路的 OpenAI 兼容 API URL</label>
        <input id="simple_key_rotator_url" class="text_pole wide100p" type="url" placeholder="https://example.com/v1" autocomplete="off">
        <label for="simple_key_rotator_keys">该线路的 API Key（每行一个）</label>
        <textarea id="simple_key_rotator_keys" class="text_pole wide100p" rows="7" placeholder="sk-key-1&#10;sk-key-2&#10;sk-key-3" spellcheck="false"></textarea>
        <div class="simple-key-rotator-meta">
          <span id="simple_key_rotator_count">当前线路已读取 0 个 Key</span>
          <div class="simple-key-rotator-actions">
            <button id="simple_key_rotator_save" class="menu_button" type="button">保存配置</button>
            <button id="simple_key_rotator_next" class="menu_button" type="button">手动切换下一个</button>
          </div>
        </div>
        <div id="simple_key_rotator_status" class="simple-key-rotator-status">状态：未启用</div>
        <small class="simple-key-rotator-hint">
          手动选择当前线路后，请求只会使用该线路绑定的 URL 和 Key。各线路的轮询进度互不影响。
        </small>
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
  const profileSelect = document.getElementById('simple_key_rotator_profile');
  const profileNameInput = document.getElementById('simple_key_rotator_profile_name');
  const urlInput = document.getElementById('simple_key_rotator_url');
  const keysInput = document.getElementById('simple_key_rotator_keys');
  const addProfileButton = document.getElementById('simple_key_rotator_add_profile');
  const deleteProfileButton = document.getElementById('simple_key_rotator_delete_profile');
  const saveButton = document.getElementById('simple_key_rotator_save');
  const nextButton = document.getElementById('simple_key_rotator_next');

  function renderProfileOptions() {
    profileSelect.replaceChildren();
    for (const profile of settings.profiles) {
      const option = document.createElement('option');
      option.value = profile.id;
      option.textContent = profile.name || '未命名线路';
      profileSelect.append(option);
    }
    profileSelect.value = settings.activeProfileId;
  }

  function loadActiveProfile() {
    const profile = getActiveProfile();
    profileSelect.value = profile.id;
    profileNameInput.value = profile.name;
    urlInput.value = profile.apiUrl;
    keysInput.value = profile.keysText;
    updateStatus();
  }

  function updateProfileFromInputs() {
    const profile = getActiveProfile();
    profile.name = profileNameInput.value;
    profile.apiUrl = urlInput.value;
    profile.keysText = keysInput.value;
    profile.currentIndex = normalizeIndex(profile.currentIndex, parseKeys(profile.keysText).length);
  }

  enabledInput.checked = settings.enabled;
  renderProfileOptions();
  loadActiveProfile();

  enabledInput.addEventListener('change', () => {
    settings.enabled = enabledInput.checked;
    saveSettings();
    updateStatus();
  });
  profileSelect.addEventListener('change', () => {
    settings.activeProfileId = profileSelect.value;
    saveSettings();
    loadActiveProfile();
  });
  profileNameInput.addEventListener('input', () => {
    const profile = getActiveProfile();
    profile.name = profileNameInput.value;
    const selectedOption = profileSelect.selectedOptions[0];
    if (selectedOption) {
      selectedOption.textContent = profile.name || '未命名线路';
    }
    saveSettings();
    updateStatus();
  });
  urlInput.addEventListener('input', () => {
    getActiveProfile().apiUrl = urlInput.value;
    saveSettings();
  });
  keysInput.addEventListener('input', () => {
    const profile = getActiveProfile();
    profile.keysText = keysInput.value;
    profile.currentIndex = normalizeIndex(profile.currentIndex, parseKeys(profile.keysText).length);
    saveSettings();
    updateStatus();
  });
  addProfileButton.addEventListener('click', () => {
    const profile = createProfile(`线路 ${settings.profiles.length + 1}`);
    settings.profiles.push(profile);
    settings.activeProfileId = profile.id;
    saveSettings();
    renderProfileOptions();
    loadActiveProfile();
  });
  deleteProfileButton.addEventListener('click', () => {
    const profile = getActiveProfile();
    if (!confirm(`确定删除“${profile.name || '未命名线路'}”及其保存的 Key 吗？`)) {
      return;
    }

    if (settings.profiles.length === 1) {
      settings.profiles[0] = createProfile('线路 1');
      settings.activeProfileId = settings.profiles[0].id;
    } else {
      settings.profiles = settings.profiles.filter((item) => item.id !== profile.id);
      settings.activeProfileId = settings.profiles[0].id;
    }
    saveSettings();
    renderProfileOptions();
    loadActiveProfile();
  });
  saveButton.addEventListener('click', () => {
    updateProfileFromInputs();
    saveSettings();
    renderProfileOptions();
    loadActiveProfile();
    toastr.success('当前线路配置已保存');
  });
  nextButton.addEventListener('click', () => {
    const profile = getActiveProfile();
    const keys = parseKeys(profile.keysText);
    if (keys.length === 0) {
      toastr.warning('请先给当前线路添加至少一个 Key');
      return;
    }
    profile.currentIndex = (normalizeIndex(profile.currentIndex, keys.length) + 1) % keys.length;
    saveSettings();
    updateStatus();
  });

  saveSettings();
  updateStatus();
}

jQuery(() => {
  registerRequestInterceptor();
  renderSettings();
});
